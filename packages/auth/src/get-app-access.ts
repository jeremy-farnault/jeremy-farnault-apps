import { apps } from "@jf/ui/config/apps";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { type Role, appAccess, roleOf } from "./access";
import { ActionError } from "./action";
import { auth } from "./auth";

/**
 * The current session, or null when signed out. Cached for the request, so a layout and its
 * page share one session read.
 */
export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

/** The sign-in page, coming back to the app afterwards. */
function signInUrl(appId: string): string {
  const authUrl = process.env.NEXT_PUBLIC_AUTH_URL ?? "http://localhost:3003";
  const href = apps.find((app) => app.id === appId)?.href ?? "";
  return /^https?:\/\//.test(href)
    ? `${authUrl}/login?redirect=${encodeURIComponent(href)}`
    : `${authUrl}/login`;
}

/**
 * For layouts and pages: the signed-in user's id. The middleware only checks that a session
 * cookie exists, so an expired one reaches the page: send it to sign-in instead of rendering
 * an empty app. The app's gate is the layout's job (it shows the lock page).
 */
export async function requireUserId(appId: string): Promise<string> {
  const session = await getSession();
  if (!session) redirect(signInUrl(appId));
  return session.user.id;
}

/**
 * Reads the current session and returns it with the viewer's role (for the app switcher's
 * locks) and their access to an app (for the lock page). One session read for both.
 */
export async function getAppAccess(appId: string) {
  const session = await getSession();
  return { session, role: roleOf(session), access: appAccess(session, appId) };
}

/** The current viewer's role, for free apps' switcher locks. Signed out counts as `basic`. */
export async function getViewerRole(): Promise<Role> {
  return roleOf(await getSession());
}

/**
 * For server actions: the signed-in user's id, or an error when they're signed out
 * ("Unauthorized") or below the app's gate ("Forbidden"). Apps without a gate are open to
 * every signed-in user.
 */
export async function requireAppAccess(appId: string): Promise<string> {
  const { session, access } = await getAppAccess(appId);
  if (!session) throw new ActionError("Unauthorized");
  if (access.status === "locked") throw new ActionError("Forbidden");
  return session.user.id;
}
