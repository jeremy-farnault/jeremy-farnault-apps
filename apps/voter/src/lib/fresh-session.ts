"use client";

import { authClient } from "@jf/auth/client";
import { useEffect } from "react";

/**
 * Refreshes the signed session cookie a little before its 5 minutes run out. Votes are server
 * actions that never reload the page, so without this a long voting streak would send every
 * vote back to the shared database for the session. Only while the page is visible: coming
 * back to the tab refreshes it anyway.
 */
const REFRESH_MS = 4 * 60 * 1000;

export function useFreshSessionCookie(signedIn: boolean) {
  useEffect(() => {
    if (!signedIn) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void authClient.getSession().catch(() => {});
    }, REFRESH_MS);
    return () => clearInterval(id);
  }, [signedIn]);
}
