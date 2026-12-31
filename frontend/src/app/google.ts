/**
 * Google sign-in through Firebase Authentication (DEC-0043).
 *
 * Firebase is prepared on Google auth screens before the person clicks. The
 * popup opens from the click; the app takes the Firebase ID token once, sends
 * it to the API, and signs Firebase out again. SiMBBiZ's own session is the
 * only session kept, and Firebase stores nothing between visits (in-memory
 * persistence).
 */

import { apiGet, apiPost, type TokenPair } from './api.ts'

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
}

/** True when the Firebase web config is present, so Google buttons can show. */
export const GOOGLE_SIGN_IN_AVAILABLE =
  typeof config.apiKey === 'string' && config.apiKey !== ''
  && typeof config.authDomain === 'string' && config.authDomain !== ''
  && typeof config.projectId === 'string' && config.projectId !== ''

export class GoogleSignInCancelled extends Error {
  override readonly name = 'GoogleSignInCancelled'
}

/** Firebase popup errors, said plainly. */
function describe(code: string): string {
  switch (code) {
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google window. Allow pop-ups for this site and try again.'
    case 'auth/unauthorized-domain':
      return 'Google sign-in is not enabled for this address yet.'
    case 'auth/network-request-failed':
      return 'Could not reach Google. Check your connection and try again.'
    case 'auth/account-exists-with-different-credential':
      return 'This email is used with another sign-in method.'
    default:
      return 'Google sign-in did not finish. Please try again.'
  }
}

type PreparedGoogleAuth = {
  sdk: typeof import('firebase/auth')
  instance: import('firebase/auth').Auth
}

let preparedAuth: PreparedGoogleAuth | null = null
let preparingAuth: Promise<void> | null = null

/** Load Firebase and set persistence before a click needs to open the popup. */
export function prepareGoogleSignIn(): Promise<void> {
  if (!GOOGLE_SIGN_IN_AVAILABLE) return Promise.reject(new Error('Google sign-in is not available.'))
  if (preparedAuth) return Promise.resolve()
  if (!preparingAuth) {
    preparingAuth = Promise.all([import('firebase/app'), import('firebase/auth')])
      .then(async ([firebase, sdk]) => {
        const app = firebase.getApps().some((existing) => existing.name === 'simbiz-web')
          ? firebase.getApp('simbiz-web')
          : firebase.initializeApp(config, 'simbiz-web')
        const instance = sdk.getAuth(app)
        await sdk.setPersistence(instance, sdk.inMemoryPersistence)
        preparedAuth = { sdk, instance }
      })
      .catch((error: unknown) => {
        preparingAuth = null
        throw error
      })
  }
  return preparingAuth
}

/** Opens the Google window and returns a fresh Firebase ID token. */
export async function getGoogleIdToken(): Promise<string> {
  if (!GOOGLE_SIGN_IN_AVAILABLE) throw new Error('Google sign-in is not available.')
  const prepared = preparedAuth
  if (!prepared) throw new Error('Google sign-in is still preparing. Please try again.')
  const provider = new prepared.sdk.GoogleAuthProvider()
  // Always show the account chooser, so a shared computer never signs in silently.
  provider.setCustomParameters({ prompt: 'select_account' })
  try {
    // Keep this call in the click's user gesture; awaiting setup first blocks the popup.
    const result = await prepared.sdk.signInWithPopup(prepared.instance, provider)
    return await result.user.getIdToken(true)
  } catch (error) {
    const code = (error as { code?: unknown }).code
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request' || code === 'auth/user-cancelled') {
      throw new GoogleSignInCancelled('cancelled', { cause: error })
    }
    throw new Error(describe(typeof code === 'string' ? code : ''), { cause: error })
  } finally {
    // Our own session takes over; Firebase keeps nothing.
    await prepared.sdk.signOut(prepared.instance).catch(() => undefined)
  }
}

/* ---------- API calls ---------- */


export interface GoogleSignedIn {
  status: 'signed_in'
  tokens: TokenPair
  linked?: boolean
  password_removed?: boolean
  created?: boolean
}

export interface GoogleChallenge {
  id: string
  token: string
  number: number
  email: string
  expires_in_seconds: number
  confirm_path: string
}

export type GoogleAuthResult = GoogleSignedIn | { status: 'confirmation_required'; challenge: GoogleChallenge }

export function googleAuthenticate(idToken: string, intent: 'sign_in' | 'sign_up', locale: 'en' | 'fr' = 'en'): Promise<GoogleAuthResult> {
  return apiPost<GoogleAuthResult>('/auth/google', { id_token: idToken, intent, locale }, { auth: false })
}

export function googleChallengeStatus(challenge: Pick<GoogleChallenge, 'id' | 'token'>, signal?: AbortSignal) {
  return apiGet<{ status: 'pending' | 'approved' | 'denied' | 'skipped' | 'completed' | 'expired'; expires_in_seconds: number }>(
    `/auth/google/challenges/${encodeURIComponent(challenge.id)}`,
    { auth: false, headers: { 'x-challenge-token': challenge.token }, ...(signal ? { signal } : {}) },
  )
}

export function completeGoogleChallenge(challenge: Pick<GoogleChallenge, 'id' | 'token'>, skip = false) {
  return apiPost<GoogleSignedIn>(`/auth/google/challenges/${encodeURIComponent(challenge.id)}/complete`, { token: challenge.token, skip }, { auth: false })
}

export function googleChallengeChoices(id: string, idToken: string) {
  return apiPost<{ choices: number[]; email: string }>(`/auth/google/challenges/${encodeURIComponent(id)}/choices`, { id_token: idToken }, { auth: false })
}

export function confirmGoogleChallenge(id: string, idToken: string, number: number) {
  return apiPost<{ status: 'approved' | 'denied'; message: string }>(`/auth/google/challenges/${encodeURIComponent(id)}/confirm`, { id_token: idToken, number }, { auth: false })
}
