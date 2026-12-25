"use client";

import { probeSession, signInHref } from "@/lib/local/auth";
import { localDb } from "@/lib/local/db";
import { pullNow, rejectAuth, useAuthRejected, useOutboxCounts } from "@/lib/local/live";
import { outboxCounts, quarantineOutbox } from "@/lib/local/outbox";
import { ActionModal } from "@jf/ui";
import { useLiveQuery } from "dexie-react-hooks";
import { type ReactNode, useEffect, useState } from "react";
import { SkeletonGrid } from "./view-states";

const AUTH_URL = process.env.NEXT_PUBLIC_AUTH_URL ?? "http://localhost:3003";

const goSignIn = () => window.location.replace(signInHref(AUTH_URL, window.location.href));

/**
 * Noter's sign-in check, in the browser (the pages are static). With a session snapshot on the
 * device the app shows at once, offline too; without one, a skeleton while the check runs.
 * Only an answer from the server (a null session, a 401, here or from a sync) signs out; a
 * network error keeps the app open with what the device holds. Unsent changes are never lost:
 * signed out with some waiting, a window asks to sign in again instead of leaving; another
 * user signing in sets them aside first.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  // undefined: the store hasn't answered yet; null: no snapshot.
  const snapshot = useLiveQuery(async () => (await localDb().getMeta("session")) ?? null, []);
  const [checked, setChecked] = useState(false);
  const rejected = useAuthRejected();
  const { pending, failed } = useOutboxCounts();
  const unsent = pending + failed;
  const [mustSignIn, setMustSignIn] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await probeSession();
      if (cancelled) return;
      const db = localDb();
      if (result.kind === "rejected") {
        rejectAuth();
        return;
      }
      if (result.kind === "signed-in") {
        const owner = await db.getMeta("userId");
        if (owner !== undefined && owner !== result.snapshot.user.id) {
          // Another account on this device: the previous one's unsent changes are set aside,
          // then the new one starts over.
          await quarantineOutbox(db, owner);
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

  // Signed out: nothing waiting means nothing to lose, so the device forgets and goes to sign
  // in; changes waiting keep everything here and ask to sign in again first.
  useEffect(() => {
    if (!rejected) return;
    void (async () => {
      const db = localDb();
      const counts = await outboxCounts(db);
      if (counts.pending + counts.failed > 0) {
        setMustSignIn(true);
        return;
      }
      await db.wipe();
      goSignIn();
    })();
  }, [rejected]);

  if (mustSignIn) {
    return (
      <>
        <SkeletonGrid />
        <ActionModal
          isOpen
          onClose={() => {}}
          size="small"
          title="Your session expired"
          paragraph={`Sign in again to save ${unsent} unsent ${unsent === 1 ? "change" : "changes"}. They stay on this device until then.`}
          primaryButton={{ label: "Sign in", onClick: goSignIn }}
          closeOnBackdropClick={false}
          closeOnEscapeKeyDown={false}
        />
      </>
    );
  }
  if (snapshot || checked) return children;
  return <SkeletonGrid />;
}
