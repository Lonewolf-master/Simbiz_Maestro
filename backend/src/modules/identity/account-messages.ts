import type { DeliveryContext } from '../../platform/http/delivery-context.ts'
import { emailTone, renderEmail, type EmailContent } from '../../platform/messaging/email-layout.ts'
import type { EmailSender } from '../../platform/messaging/email.ts'
import type { SmsSender } from '../../platform/messaging/sms.ts'

/**
 * Every email and SMS about an account (DEC-0057): verification link,
 * welcome, one-time codes and the "password changed" notice. Emails use the
 * shared layout: bright between 06:00 and 18:00 in the reader's zone, dark
 * otherwise. Codes appear as 8 plain digits in the text part.
 */

export interface MessageRecipient {
  email: string
  display_name: string
  phone?: string | null
}

/** Links inside the two apps. */
const PATHS = {
  web: { verify: '/auth/verify-email', forgot: '/auth/forgot-password', activate: '/auth/activate', home: '/' },
  admin: { forgot: '/forgot-password', activate: '/activate', home: '/' },
} as const

function firstName(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? ''
  return first === '' ? 'there' : first.slice(0, 60)
}

function url(context: DeliveryContext, path: string, query?: Record<string, string>): string {
  const target = new URL(path, `${context.appUrl}/`)
  for (const [key, value] of Object.entries(query ?? {})) target.searchParams.set(key, value)
  return target.toString()
}

function when(context: DeliveryContext, at: Date): string {
  try {
    return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: context.timeZone, timeZoneName: 'short' }).format(at)
  } catch {
    return at.toISOString()
  }
}

export interface AccountMessagesDeps {
  email: EmailSender
  sms: SmsSender
  now?: () => Date
}

export function createAccountMessages(deps: AccountMessagesDeps) {
  const { email, sms } = deps
  const now = deps.now ?? (() => new Date())

  async function sendEmail(to: MessageRecipient, context: DeliveryContext, content: EmailContent, tag: string) {
    const rendered = renderEmail(content, { tone: emailTone(context.timeZone, now()), assetBaseUrl: context.assetBaseUrl, appUrl: url(context, PATHS[context.surface].home) })
    await email.send({ to: to.email, toName: to.display_name, subject: rendered.subject, html: rendered.html, text: rendered.text, tags: [tag] })
  }

  return {
    get emailAvailable() { return email.available },
    get smsAvailable() { return sms.available },

    /** The link that confirms a new email-and-password account. */
    async verifyEmail(to: MessageRecipient, context: DeliveryContext, link: { id: string; token: string; ttlMinutes: number }) {
      const name = firstName(to.display_name)
      await sendEmail(to, context, {
        subject: 'Confirm your email for SiMBBiZ',
        preheader: 'Open the link, then tap the number shown where you are signing up.',
        heading: 'Confirm your email',
        paragraphs: [
          `Hello ${name}, you are creating a SiMBBiZ account with this email address.`,
          'Open the link below, then tap the number shown on the screen where you are signing up. That screen then continues to SiMBBiZ by itself.',
        ],
        button: { label: 'Confirm my email', url: url(context, PATHS.web.verify, { c: link.id, t: link.token }) },
        footnotes: [
          `The link works for ${link.ttlMinutes} minutes.`,
          'Did not sign up? Ignore this email. Nothing is confirmed without the number on the sign-up screen.',
        ],
      }, 'email-verification')
    },

    /** Once per account, when it is first ready to use. */
    async welcome(to: MessageRecipient, context: DeliveryContext, kind: 'member' | 'staff') {
      const name = firstName(to.display_name)
      if (kind === 'staff') {
        await sendEmail(to, context, {
          subject: 'Welcome to the SiMBBiZ team',
          preheader: 'Your admin portal account is active.',
          heading: `Welcome to the team, ${name}`,
          paragraphs: [
            'Your SiMBBiZ admin portal account is active. Sign in with your email and the password you just chose.',
            'For extra safety, turn on the authenticator app in the portal under My account → Security.',
          ],
          button: { label: 'Open the admin portal', url: url(context, PATHS.admin.home) },
          footnotes: ['If you did not expect this account, tell the SiMBBiZ Super Admin.'],
        }, 'welcome-staff')
        return
      }
      await sendEmail(to, context, {
        subject: `Welcome to SiMBBiZ, ${name}`,
        preheader: 'Your account is ready. Discover stores and products near you.',
        heading: `Welcome to SiMBBiZ, ${name}`,
        paragraphs: [
          'Your account is ready.',
          'Follow the stores you like, save products for later and reach vendors directly on WhatsApp.',
          'Selling? Open your own store from your account whenever you are ready.',
        ],
        button: { label: 'Open SiMBBiZ', url: url(context, PATHS.web.home) },
        footnotes: ['You received this because a SiMBBiZ account was created with this email address. If it was not you, reset the password from the sign-in page.'],
      }, 'welcome')
    },

    /** An 8-digit code by email. */
    async codeEmail(to: MessageRecipient, context: DeliveryContext, purpose: 'password_reset' | 'account_activation', code: string) {
      const name = firstName(to.display_name)
      if (purpose === 'account_activation') {
        await sendEmail(to, context, {
          subject: 'Activate your SiMBBiZ account',
          preheader: 'Your activation code is inside. It works for 24 hours.',
          heading: 'Activate your account',
          paragraphs: [
            `Hello ${name}, a SiMBBiZ account was created for you.`,
            'Open the activation page, enter your email address and this code, then choose your own password.',
          ],
          code: { label: 'Activation code', value: code },
          button: { label: 'Activate my account', url: url(context, PATHS[context.surface].activate) },
          footnotes: ['The code expires in 24 hours and works once. Never share it: SiMBBiZ staff will never ask for it.'],
        }, 'account-activation')
        return
      }
      await sendEmail(to, context, {
        subject: 'Your SiMBBiZ password reset code',
        preheader: 'Your code is inside. It expires in 10 minutes.',
        heading: 'Reset your password',
        paragraphs: [`Hello ${name}, use this code to reset your SiMBBiZ password.`],
        code: { label: 'Your code', value: code },
        footnotes: [
          'The code expires in 10 minutes and works once.',
          'Did not ask for it? Ignore this email; your password stays the same. SiMBBiZ staff will never ask for this code.',
        ],
      }, 'password-reset')
    },

    /** An 8-digit code by SMS (kept under 160 characters). */
    async codeSms(phone: string, purpose: 'password_reset' | 'account_activation', code: string) {
      const text = purpose === 'password_reset'
        ? `SiMBBiZ: your password reset code is ${code}. It expires in 10 minutes. Never share it.`
        : `SiMBBiZ: your activation code is ${code}. It expires in 24 hours. Never share it.`
      await sms.send({ to: phone, text, tag: purpose === 'password_reset' ? 'password-reset' : 'account-activation' })
    },

    /**
     * After a reset or a change: an email, and an SMS too when the account has
     * a phone and SMS is on. Each part is best effort.
     */
    async passwordChanged(to: MessageRecipient, context: DeliveryContext, how: 'reset' | 'changed') {
      const name = firstName(to.display_name)
      const jobs: Promise<void>[] = []
      if (email.available) {
        jobs.push(sendEmail(to, context, {
          subject: 'Your SiMBBiZ password was changed',
          preheader: 'If this was you, there is nothing else to do.',
          heading: 'Your password was changed',
          paragraphs: [
            `Hello ${name}, the password for your SiMBBiZ account was ${how === 'reset' ? 'reset' : 'changed'} on ${when(context, now())}.`,
            how === 'reset' ? 'For your safety, every device was signed out.' : 'For your safety, your other devices were signed out.',
            'If this was you, there is nothing else to do. If it was not, reset your password now.',
          ],
          button: { label: 'Reset my password', url: url(context, PATHS[context.surface].forgot) },
        }, 'password-changed'))
      }
      if (sms.available && typeof to.phone === 'string' && to.phone !== '') {
        jobs.push(sms.send({ to: to.phone, text: 'SiMBBiZ: your password was just changed. If this was not you, reset it now from the sign-in page.', tag: 'password-changed' }))
      }
      const results = await Promise.allSettled(jobs)
      const failed = results.filter((each) => each.status === 'rejected').length
      if (failed > 0) console.error(JSON.stringify({ event: 'password_notice_failed', failed }))
    },
  }
}

export type AccountMessages = ReturnType<typeof createAccountMessages>
