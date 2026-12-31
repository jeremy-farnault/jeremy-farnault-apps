import "server-only";
import { account, db } from "@jf/db";
import { and, eq, isNotNull } from "drizzle-orm";
import { sendEmail } from "./email";

/** How long a reset link works: 30 minutes. */
export const RESET_LINK_SECONDS = 30 * 60;

/**
 * Whether the user signs in with a password (an email-and-password account with a hash), as
 * opposed to Google only. Only they can change or reset one: a reset for a Google-only
 * account would add a password to it, which isn't offered.
 */
export async function hasPassword(userId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: account.id })
    .from(account)
    .where(
      and(
        eq(account.userId, userId),
        eq(account.providerId, "credential"),
        isNotNull(account.password)
      )
    )
    .limit(1);
  return row !== undefined;
}

/**
 * Better Auth's `sendResetPassword`: emails the link, but only to an account with a password.
 * The answer to the request is the same either way, so it never tells whether an address has
 * an account, or which kind.
 */
export async function sendPasswordReset(
  { user, url }: { user: { id: string; email: string }; url: string },
  deps: { hasPassword: (userId: string) => Promise<boolean>; send: typeof sendEmail } = {
    hasPassword,
    send: sendEmail,
  }
): Promise<void> {
  if (!(await deps.hasPassword(user.id))) return;
  await deps.send({
    to: user.email,
    subject: "Reset your password",
    html: `<p>Someone asked to reset the password of this account. <a href="${url}">Choose a new password</a>; the link works for 30 minutes, once.</p><p>If it wasn't you, ignore this email: your password stays as it is.</p>`,
  });
}
