"use client";

import { useSessionRole } from "@jf/auth/client";
import { ViewerRoleProvider } from "@jf/ui";
import type { ReactNode } from "react";

// Indexer reads the session in the browser so its pages stay static: the role for the app
// switcher's and the tiles' locks comes from the client session.
export function SessionRoleProvider({ children }: { children: ReactNode }) {
  return <ViewerRoleProvider role={useSessionRole()}>{children}</ViewerRoleProvider>;
}
