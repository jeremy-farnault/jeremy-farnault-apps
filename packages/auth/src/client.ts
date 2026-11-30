"use client";

import { inferAdditionalFields } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { type Role, roleOf } from "./access";
import type { auth } from "./auth";

export const authClient = createAuthClient({
  baseURL: process.env.NEXT_PUBLIC_AUTH_URL ?? "http://localhost:3003",
  fetchOptions: {
    credentials: "include",
  },
  // Types the user's role and request time on the client session.
  plugins: [inferAdditionalFields<typeof auth>()],
});

export const { signIn, signOut, signUp, useSession } = authClient;

/**
 * The viewer's role from the client session, for pages that read the session in the browser
 * (Indexer). Undefined while the session loads; signed out counts as `basic`.
 */
export function useSessionRole(): Role | undefined {
  const { data, isPending } = useSession();
  return isPending ? undefined : roleOf(data);
}
