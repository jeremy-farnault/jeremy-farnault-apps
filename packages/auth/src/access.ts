import { ROLES, type Role, apps, isLockedFor } from "@jf/ui/config/apps";

export type { Role } from "@jf/ui/config/apps";
export { hasRole } from "@jf/ui/config/apps";

/**
 * Whether the viewer can use an app. A locked result carries what the lock page shows: the
 * app's reason, and whether the viewer has already asked for access.
 */
export type AppAccess =
  | { status: "open" }
  | { status: "locked"; reason: string; requested: boolean };

/** The part of a session the gate reads. No session means a signed-out viewer. */
export interface AccessSession {
  user: { role?: string | null | undefined; accessRequestedAt?: Date | string | null | undefined };
}

/** The viewer's role; anything missing or unknown counts as `basic`. */
export function roleOf(session: AccessSession | null | undefined): Role {
  const role = session?.user.role;
  return ROLES.includes(role as Role) ? (role as Role) : "basic";
}

/**
 * The access a session has to an app. Pure: route handlers pass the session they hold; layouts,
 * pages and server actions use `getAppAccess` from the main entry, which reads it.
 * Apps without a gate, or unknown ids, are open.
 */
export function appAccess(session: AccessSession | null | undefined, appId: string): AppAccess {
  const app = apps.find((candidate) => candidate.id === appId);
  if (!app?.gate || !isLockedFor(app, roleOf(session))) return { status: "open" };
  return {
    status: "locked",
    reason: app.gate.reason,
    requested: Boolean(session?.user.accessRequestedAt),
  };
}
