/**
 * The SiMBBiZ email layout (DEC-0057): Google's Clarity look, bright by day
 * and dark by night in the reader's own time zone. Like the auth screens it
 * has no card and no borders: the wordmark centred at the top, then a centred
 * heading, text and pill button on the page colour, full width up to 600 px.
 *
 * - Table layout and inline styles, because email clients ignore most CSS.
 * - Every piece of dynamic text is escaped here; callers pass plain text.
 * - Each email also has a plain-text part for clients that do not show HTML.
 * - The wordmark is a PNG (most email clients cannot show SVG), served by the
 *   API at /api/v1/brand/email/wordmark-{light,dark}.png. Its alt text reads
 *   "SiMBBiZ" when images are blocked.
 */

export type EmailTone = 'light' | 'dark'

/** Day is 06:00–17:59 in the reader's zone: bright. Otherwise dark. */
export const DAY_STARTS_AT_HOUR = 6
export const NIGHT_STARTS_AT_HOUR = 18

/**
 * Clarity Light and Clarity Dark (packages/ui-theme/themes.css). The email has
 * no card and no borders: like the auth screens, the text sits straight on the
 * page colour, and only the code block has a soft fill.
 */
const PALETTES = {
  light: {
    page: '#ffffff',
    surface: '#f0f4f9',
    text: '#1f1f1f',
    secondary: '#444746',
    muted: '#545756',
    faint: '#646766',
    primary: '#0b57d0',
    primaryInk: '#ffffff',
    link: '#0b57d0',
  },
  dark: {
    page: '#131314',
    surface: '#1e1f20',
    text: '#e3e3e3',
    secondary: '#c4c7c5',
    muted: '#a9acaa',
    faint: '#8e918f',
    primary: '#a8c7fa',
    primaryInk: '#062e6f',
    link: '#a8c7fa',
  },
} as const

/** Google Sans from Google Fonts where the mail app loads web fonts; system fonts otherwise. */
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Google+Sans:wght@400;500;700&display=swap'
const FONT = "'Google Sans', 'Google Sans Text', Roboto, 'Segoe UI', Helvetica, Arial, sans-serif"
const CODE_FONT = "'Google Sans', 'Roboto Mono', Menlo, Consolas, monospace"

/** Wordmark size in the email (the PNG is 418 × 84, so it stays sharp on 2× screens). */
const LOGO_WIDTH = 160
const LOGO_HEIGHT = 32

/** The hour (0–23) in `timeZone` at `now`; falls back to UTC for an unknown zone. */
export function hourIn(timeZone: string, now: Date = new Date()): number {
  const format = (zone: string) => new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', hourCycle: 'h23' }).format(now)
  let text: string
  try {
    text = format(timeZone)
  } catch {
    text = format('UTC')
  }
  const hour = Number.parseInt(text, 10)
  return Number.isFinite(hour) ? hour % 24 : 12
}

export function emailTone(timeZone: string, now: Date = new Date()): EmailTone {
  const hour = hourIn(timeZone, now)
  return hour >= DAY_STARTS_AT_HOUR && hour < NIGHT_STARTS_AT_HOUR ? 'light' : 'dark'
}

export interface EmailContent {
  subject: string
  /** Shown by inbox lists after the subject; never shown in the body. */
  preheader: string
  heading: string
  paragraphs: string[]
  /** A one-time code, shown large. */
  code?: { label: string; value: string }
  /** A pill button, with the address written out below it. */
  button?: { label: string; url: string }
  /** Small print under the card body. */
  footnotes?: string[]
}

export interface EmailRenderOptions {
  tone: EmailTone
  /** Base URL that serves /api/v1/brand/email/*.png. */
  assetBaseUrl: string
  /** Where the wordmark links to. */
  appUrl: string
}

export interface RenderedEmail {
  subject: string
  html: string
  text: string
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function safeUrl(url: string): string {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : '#'
  } catch {
    return '#'
  }
}

export function renderEmail(content: EmailContent, options: EmailRenderOptions): RenderedEmail {
  const p = PALETTES[options.tone]
  const base = options.assetBaseUrl.replace(/\/+$/, '')
  const logo = `${base}/api/v1/brand/email/wordmark-${options.tone}.png`
  const appUrl = safeUrl(options.appUrl)

  // The first paragraph reads as the lead, a step larger, like the auth screens' subtitle.
  const paragraph = (text: string, index: number) => index === 0
    ? `<p style="margin:0 0 16px;font-family:${FONT};font-size:16.2px;line-height:25px;color:${p.secondary};text-align:center;">${escapeHtml(text)}</p>`
    : `<p style="margin:0 0 16px;font-family:${FONT};font-size:14.3px;line-height:23px;color:${p.secondary};text-align:center;">${escapeHtml(text)}</p>`

  const code = content.code === undefined ? '' : `
      <tr><td align="center" style="padding:8px 0 24px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:320px;border-collapse:separate;">
          <tr><td align="center" bgcolor="${p.surface}" style="background:${p.surface};border-radius:16px;padding:14px 12px 16px;">
            <div style="font-family:${FONT};font-size:11.4px;line-height:15px;font-weight:500;letter-spacing:0.1em;text-transform:uppercase;color:${p.faint};padding-bottom:4px;">${escapeHtml(content.code.label)}</div>
            <div style="font-family:${CODE_FONT};font-size:26px;line-height:32px;font-weight:700;letter-spacing:0.2em;text-indent:0.2em;color:${p.text};">${escapeHtml(content.code.value)}</div>
          </td></tr>
        </table>
      </td></tr>`

  const button = content.button === undefined ? '' : `
      <tr><td align="center" style="padding:12px 0 16px;">
        <table role="presentation" align="center" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto;">
          <tr><td align="center" bgcolor="${p.primary}" style="border-radius:999px;">
            <a href="${escapeHtml(safeUrl(content.button.url))}" target="_blank" rel="noopener" style="display:inline-block;min-width:190px;padding:13px 34px;font-family:${FONT};font-size:15.2px;line-height:19px;font-weight:500;color:${p.primaryInk};text-align:center;text-decoration:none;border-radius:999px;">${escapeHtml(content.button.label)}</a>
          </td></tr>
        </table>
      </td></tr>
      <tr><td align="center" style="padding:0 0 28px;">
        <p style="margin:0;font-family:${FONT};font-size:11.4px;line-height:17px;color:${p.faint};text-align:center;">If the button does not work, copy this address into your browser:<br><a href="${escapeHtml(safeUrl(content.button.url))}" style="color:${p.link};word-break:break-all;">${escapeHtml(content.button.url)}</a></p>
      </td></tr>`

  const footnotes = (content.footnotes ?? []).map((note) =>
    `<p style="margin:0 0 8px;font-family:${FONT};font-size:12.4px;line-height:19px;color:${p.muted};text-align:center;">${escapeHtml(note)}</p>`).join('')

  const html = `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="${options.tone}">
<meta name="supported-color-schemes" content="${options.tone}">
<title>${escapeHtml(content.subject)}</title>
<link href="${FONT_CSS}" rel="stylesheet">
<style>
  :root { color-scheme: ${options.tone}; supported-color-schemes: ${options.tone}; }
  body { margin: 0; padding: 0; width: 100%; background: ${p.page}; }
  a { color: ${p.link}; }
  @media (max-width: 600px) {
    .outer { padding: 32px 20px 28px !important; }
    .heading { font-size: 22.8px !important; line-height: 30px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;width:100%;background:${p.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${escapeHtml(content.preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${p.page}" style="width:100%;background:${p.page};">
  <tr><td class="outer" align="center" style="padding:48px 24px 40px;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;">
      <tr><td align="center" style="padding:0 0 36px;">
        <a href="${escapeHtml(appUrl)}" target="_blank" rel="noopener" style="display:inline-block;text-decoration:none;">
          <img src="${escapeHtml(logo)}" width="${LOGO_WIDTH}" height="${LOGO_HEIGHT}" alt="SiMBBiZ" style="display:block;margin:0 auto;border:0;outline:none;width:${LOGO_WIDTH}px;height:${LOGO_HEIGHT}px;font-family:${FONT};font-size:26.6px;line-height:32px;font-weight:700;color:${p.text};">
        </a>
      </td></tr>
      <tr><td align="center" style="padding:0 0 16px;">
        <h1 class="heading" style="margin:0;font-family:${FONT};font-size:28.5px;line-height:36px;font-weight:700;letter-spacing:-0.02em;color:${p.text};text-align:center;">${escapeHtml(content.heading)}</h1>
      </td></tr>
      <tr><td align="center" style="padding:0 0 8px;">${content.paragraphs.map(paragraph).join('')}</td></tr>${code}${button}
      ${footnotes === '' ? '' : `<tr><td align="center" style="padding:4px 0 0;">${footnotes}</td></tr>`}
      <tr><td align="center" style="padding:40px 0 0;">
        <p style="margin:0;font-family:${FONT};font-size:11.4px;line-height:17px;color:${p.faint};text-align:center;">SiMBBiZ · Discover stores and products near you.<br>This is an automatic message about your account; replies are not read.</p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`

  const text = [
    content.heading,
    '',
    ...content.paragraphs.flatMap((each) => [each, '']),
    ...(content.code !== undefined ? [`${content.code.label}: ${content.code.value}`, ''] : []),
    ...(content.button !== undefined ? [`${content.button.label}: ${content.button.url}`, ''] : []),
    ...(content.footnotes ?? []).flatMap((each) => [each, '']),
    '—',
    'SiMBBiZ · This is an automatic message about your account; replies are not read.',
  ].join('\n')

  return { subject: content.subject, html, text }
}
