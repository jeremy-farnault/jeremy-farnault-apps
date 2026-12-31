"use server";

import { headers } from "next/headers";
import { auth } from "./auth";
import { hasPassword } from "./password";

/** Whether the signed-in user has a password to change (the user menu's row). */
export async function sessionHasPassword(): Promise<boolean> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return false;
  return hasPassword(session.user.id);
}
