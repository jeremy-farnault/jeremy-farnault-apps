/** Better Auth's default: a password under 8 characters is refused. */
export const MIN_PASSWORD_LENGTH = 8;

/** What's wrong with a new password and its confirmation, or null when they're fine. */
export function newPasswordProblem(password: string, confirmation: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters`;
  }
  if (password !== confirmation) return "The two passwords don't match";
  return null;
}
