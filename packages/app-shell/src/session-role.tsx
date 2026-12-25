"use client";

import { useSessionRole } from "@jf/auth/client";
import { ViewerRoleProvider } from "@jf/ui";
import type { ReactNode } from "react";

/** The viewer's role from the browser's session, for the app switcher's locks. */
export function SessionRoleProvider({ children }: { children: ReactNode }) {
  return <ViewerRoleProvider role={useSessionRole() ?? "basic"}>{children}</ViewerRoleProvider>;
}
