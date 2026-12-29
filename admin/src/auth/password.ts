export const PASSWORD_HINT = 'At least 10 characters, with a letter and a number. Avoid a password you use elsewhere.'

export function passwordProblem(password: string, confirm: string): string | null {
  if (password.length < 10 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) return PASSWORD_HINT
  if (password.length > 256) return 'Use at most 256 characters.'
  if (password !== confirm) return 'The two passwords do not match.'
  return null
}
