"use client";

import { probeSession, signInHref } from "@/lib/local/auth";
import { localDb } from "@/lib/local/db";
import { pullNow } from "@/lib/local/live";
import { useLiveQuery } from "dexie-react-hooks";
import { type ReactNode, useEffect, useState } from "react";
import { SkeletonGrid } from "./view-states";

const AUTH_URL = process.env.NEXT_PUBLIC_AUTH_URL ?? "http://localhost:3003";

/**
 * Noter's sign-in check, in the browser (the pages are static). With a session snapshot on the
 * device the app shows at once, offline too; without one, a skeleton while the check runs.
 * Only an answer from the server (a null session, a 401) sends the visitor to sign in; a
 * network error keeps them in the app with what the device holds.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  // undefined: the store hasn't answered yet; null: no snapshot.
  const snapshot = useLiveQuery(async () => (await localDb().getMeta("session")) ?? null, []);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await probeSession();
      if (cancelled) return;
      const db = localDb();
      if (result.kind === "rejected") {
        // Nothing unsent to lose in phase 2: the device keeps nobody's notes.
        await db.wipe();
        window.location.replace(signInHref(AUTH_URL, window.location.href));
        return;
      }
      if (result.kind === "signed-in") {
        const owner = await db.getMeta("userId");
        if (owner !== undefined && owner !== result.snapshot.user.id) {
          // Another account on this device: start over with theirs.
          await db.wipe();
          await db.setMeta("session", result.snapshot);
          void pullNow();
        } else {
          await db.setMeta("session", result.snapshot);
        }
      }
      setChecked(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (snapshot || checked) return children;
  return <SkeletonGrid />;
}
