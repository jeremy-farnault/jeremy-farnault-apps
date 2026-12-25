"use client";

import { localDb } from "@/lib/local/db";
import { createSync } from "@/lib/local/sync";
import { useEffect } from "react";

const PULL_EVERY_MS = 5 * 60 * 1000;

let sync: ReturnType<typeof createSync> | undefined;

/** The page's pull sync (one per page), for writes to call after they land. */
export function localSync() {
  sync ??= createSync(localDb());
  return sync;
}

/**
 * Keeps the device's copy of Noter current: a pull when the app opens, comes back to the
 * foreground or back online, and every 5 minutes. Nothing on screen reads the copy yet (Local
 * First ticket 10); renders nothing.
 */
export function LocalSync() {
  useEffect(() => {
    const pull = () => void localSync().pull();
    const onVisible = () => {
      if (document.visibilityState === "visible") pull();
    };
    pull();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", pull);
    const timer = setInterval(pull, PULL_EVERY_MS);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", pull);
      clearInterval(timer);
    };
  }, []);
  return null;
}
