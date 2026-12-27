"use client";

import { localDb } from "@/lib/local/db";
import { outboxCounts } from "@/lib/local/outbox";
import { type BeforeLogout, UserMenuFor } from "@jf/app-shell/user-menu";
import { roleOf } from "@jf/auth/access";
import { ConfirmDialog, ViewerRoleProvider } from "@jf/ui";
import { useLiveQuery } from "dexie-react-hooks";
import { type ReactNode, useRef, useState } from "react";

const useSnapshot = () => useLiveQuery(() => localDb().getMeta("session"), []);

/** The switcher's locks follow the role in the device's session snapshot, offline too. */
export function NoterViewer({ children }: { children: ReactNode }) {
  const snapshot = useSnapshot();
  return <ViewerRoleProvider role={roleOf(snapshot)}>{children}</ViewerRoleProvider>;
}

/**
 * The user menu from the snapshot, so it shows offline. Signing out with changes not yet sent
 * asks first: they stay on the device (with the notes) for the next sign-in, never deleted.
 */
export function NoterUserMenu() {
  const [unsent, setUnsent] = useState(0);
  const answer = useRef<((choice: "keep" | "cancel") => void) | null>(null);

  const beforeLogout: BeforeLogout = async () => {
    const { pending, failed } = await outboxCounts(localDb());
    if (pending + failed === 0) return "clear";
    setUnsent(pending + failed);
    return new Promise((resolve) => {
      answer.current = resolve;
    });
  };
  const settle = (choice: "keep" | "cancel") => {
    answer.current?.(choice);
    answer.current = null;
    setUnsent(0);
  };

  return (
    <>
      <UserMenuFor user={useSnapshot()?.user} beforeLogout={beforeLogout} />
      <ConfirmDialog
        isOpen={unsent > 0}
        onClose={() => settle("cancel")}
        title="Sign out with unsent changes?"
        paragraph={`${unsent} ${unsent === 1 ? "change hasn't" : "changes haven't"} reached the server yet. They stay on this device and are sent when you sign in again.`}
        confirmLabel="Sign out"
        onConfirm={async () => settle("keep")}
      />
    </>
  );
}
