"use client";

import { type ReactNode, createContext, useContext } from "react";
import type { Role } from "../config/apps";

// The signed-in viewer's role, for the places that list apps (the app switcher, Indexer's
// tiles) to mark the gated ones as locked. Undefined while it isn't known: then nothing is
// marked, so an approved viewer never sees locks flash.
const ViewerRoleContext = createContext<Role | undefined>(undefined);

export function ViewerRoleProvider({
  role,
  children,
}: { role: Role | undefined; children: ReactNode }) {
  return <ViewerRoleContext.Provider value={role}>{children}</ViewerRoleContext.Provider>;
}

export function useViewerRole(): Role | undefined {
  return useContext(ViewerRoleContext);
}
