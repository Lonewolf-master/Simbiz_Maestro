/** Only same-origin paths ("/x", never "//host") are accepted as targets. */
export function isSafePath(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//')
}

/**
 * Accounts are optional (AC-0011: anonymous browsing; AC-0014: only social
 * actions need an account). Guests return to the page they came from when it
 * is public, otherwise to Home.
 */
export const MEMBER_ONLY_PREFIXES = ['/account', '/saved', '/notifications', '/create', '/vendor']
