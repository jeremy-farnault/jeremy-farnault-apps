"use client";

import { localDb } from "@/lib/local/db";
import { UserMenuFor } from "@jf/app-shell/user-menu";
import { roleOf } from "@jf/auth/access";
import { ViewerRoleProvider } from "@jf/ui";
import { useLiveQuery } from "dexie-react-hooks";
import type { ReactNode } from "react";

const useSnapshot = () => useLiveQuery(() => localDb().getMeta("session"), []);

/** The switcher's locks follow the role in the device's session snapshot, offline too. */
export function NoterViewer({ children }: { children: ReactNode }) {
  const snapshot = useSnapshot();
  return <ViewerRoleProvider role={roleOf(snapshot)}>{children}</ViewerRoleProvider>;
}

/** The user menu from the snapshot, so it shows offline. */
export function NoterUserMenu() {
  return <UserMenuFor user={useSnapshot()?.user} />;
}
