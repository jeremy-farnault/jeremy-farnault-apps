"use client";

import { inferAdditionalFields } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { type Role, roleOf } from "./access";
import type { auth } from "./auth";

/**
 * An auth client. With a `baseURL`, it talks to that app's /api/auth, cookies included (the
 * shared client below, on the auth app). Without one, it talks to the page's own origin, for
 * an app that mounts the Better Auth handler itself (Noter): no cross-origin request, no CORS
 * preflight.
 */
export function createAppAuthClient(baseURL?: string) {
  return createAuthClient({
    ...(baseURL ? { baseURL } : {}),
    fetchOptions: { credentials: baseURL ? "include" : "same-origin" },
    // Types the user's role and request time on the client session.
    plugins: [inferAdditionalFields<typeof auth>()],
  });
}

export const authClient = createAppAuthClient(
  process.env.NEXT_PUBLIC_AUTH_URL ?? "http://localhost:3003"
);

export const { signIn, signOut, signUp, useSession } = authClient;

/**
 * The viewer's role from the client session, for pages that read the session in the browser
 * (Indexer). Undefined while the session loads; signed out counts as `basic`.
 */
export function useSessionRole(): Role | undefined {
  const { data, isPending } = useSession();
  return isPending ? undefined : roleOf(data);
}
