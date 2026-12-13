import { headers } from "next/headers";
import { type Role, appAccess, roleOf } from "./access";
import { ActionError } from "./action";
import { auth } from "./auth";

/**
 * Reads the current session and returns it with the viewer's role (for the app switcher's
 * locks) and their access to an app (for the lock page). One session read for both.
 */
export async function getAppAccess(appId: string) {
  const session = await auth.api.getSession({ headers: await headers() });
  return { session, role: roleOf(session), access: appAccess(session, appId) };
}

/** The current viewer's role, for free apps' switcher locks. Signed out counts as `basic`. */
export async function getViewerRole(): Promise<Role> {
  return roleOf(await auth.api.getSession({ headers: await headers() }));
}

/**
 * For a gated app's server actions: the signed-in user's id, or an error when they're signed
 * out ("Unauthorized") or below the app's gate ("Forbidden").
 */
export async function requireAppAccess(appId: string): Promise<string> {
  const { session, access } = await getAppAccess(appId);
  if (!session) throw new ActionError("Unauthorized");
  if (access.status === "locked") throw new ActionError("Forbidden");
  return session.user.id;
}
