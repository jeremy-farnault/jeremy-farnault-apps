"use server";

import { db, user } from "@jf/db";
import { apps } from "@jf/ui/config/apps";
import { and, eq, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { appAccess } from "./access";
import { auth } from "./auth";
import { sendEmail } from "./email";

const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c
  );

/**
 * Asks for `approved`, from the lock page of `appId`. One request covers every app: the first
 * one stores when the user asked and emails the admin (ADMIN_EMAIL), naming the app it came
 * from. Asking again, or from an app that's already open, changes nothing and sends nothing.
 */
export async function requestAccess(appId: string): Promise<void> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) throw new Error("Unauthorized");
  const access = appAccess(session, appId);
  if (access.status === "open" || access.requested) return;

  const adminEmail = process.env.ADMIN_EMAIL;
  if (!adminEmail) throw new Error("ADMIN_EMAIL is not set");

  // Only the update that finds the request time empty sends the email, so a double press
  // can't send two.
  const now = new Date();
  const updated = await db
    .update(user)
    .set({ accessRequestedAt: now })
    .where(and(eq(user.id, session.user.id), isNull(user.accessRequestedAt)))
    .returning({ id: user.id });
  if (updated.length === 0) return;

  const appName = apps.find((app) => app.id === appId)?.name ?? appId;
  const name = escapeHtml(session.user.name);
  const email = escapeHtml(session.user.email);
  try {
    await sendEmail({
      to: adminEmail,
      subject: `Access request from ${session.user.name}`,
      html: `<p><strong>${name}</strong> (${email}) asked for access from ${escapeHtml(appName)}.</p><p>To approve: <code>UPDATE "user" SET "role" = 'approved' WHERE "email" = '${email}';</code></p>`,
    });
  } catch (error) {
    // Undo the request so the button offers it again rather than claiming it went through.
    await db
      .update(user)
      .set({ accessRequestedAt: null })
      .where(and(eq(user.id, session.user.id), eq(user.accessRequestedAt, now)));
    throw error;
  }
}
