"use client";

import { pullNow } from "@/lib/local/live";
import { useEffect } from "react";

const PULL_EVERY_MS = 5 * 60 * 1000;

/**
 * Keeps the device's copy of Noter current: a pull when the app opens, comes back to the
 * foreground or back online, and every 5 minutes. Writes pull too (`write` in lib/local/live).
 * Renders nothing.
 */
export function LocalSync() {
  useEffect(() => {
    const pull = () => void pullNow();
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
