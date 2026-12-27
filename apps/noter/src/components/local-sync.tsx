"use client";

import { flushNow, pullNow } from "@/lib/local/live";
import { useEffect } from "react";

const PULL_EVERY_MS = 5 * 60 * 1000;
/** The outbox retries this often while it holds changes (a flush with nothing due is free). */
const FLUSH_EVERY_MS = 30 * 1000;

/**
 * Keeps the device's copy of Noter current, and sends its changes: the outbox flushes and a
 * pull follows when the app opens, comes back to the foreground or back online; the outbox
 * retries every 30 s, and a pull runs every 5 minutes. All page-side: no Background Sync (not
 * on iOS Safari). Renders nothing.
 */
export function LocalSync() {
  useEffect(() => {
    // Changes first, so the pull that follows already has them.
    // Back online or back in the app: waiting changes go now, whatever their backoff said.
    const sync = () => void flushNow(true).finally(() => void pullNow());
    const onVisible = () => {
      if (document.visibilityState === "visible") sync();
    };
    sync();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", sync);
    const pullTimer = setInterval(() => void pullNow(), PULL_EVERY_MS);
    const flushTimer = setInterval(() => void flushNow(), FLUSH_EVERY_MS);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", sync);
      clearInterval(pullTimer);
      clearInterval(flushTimer);
    };
  }, []);
  return null;
}
