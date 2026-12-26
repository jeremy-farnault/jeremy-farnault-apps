"use client";

import { useSyncExternalStore } from "react";

// Whether Noter can reach its server, as the app has seen it: offline on the browser's
// `offline` event or a pull that failed; online again only after a pull succeeds
// (`navigator.onLine` alone lies: a captive portal is "online"). Offline, everything stays
// editable: changes wait in the outbox (Local First ticket 19). The banner says so.

// A page opened with no network starts offline (the `offline` event fired before it loaded).
let offline = typeof navigator !== "undefined" && navigator.onLine === false;
const listeners = new Set<() => void>();

function set(next: boolean) {
  if (offline === next) return;
  offline = next;
  for (const listener of listeners) listener();
}

export const markOffline = () => set(true);
export const markOnline = () => set(false);
export const isOffline = () => offline;

export function subscribeConnection(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useOffline(): boolean {
  return useSyncExternalStore(subscribeConnection, isOffline, () => false);
}

if (typeof window !== "undefined") window.addEventListener("offline", markOffline);
