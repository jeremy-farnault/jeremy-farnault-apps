"use client";

import { useSyncExternalStore } from "react";

// Whether Noter can reach its server, as the app has seen it: offline on the browser's
// `offline` event, a write that couldn't leave or a pull that failed; online again only after
// a pull succeeds (`navigator.onLine` alone lies: a captive portal is "online"). While offline
// the app reads only (Local First ticket 13).

let offline = false;
const listeners = new Set<() => void>();
/** Saves that couldn't leave, retried once the connection is back (latest per key). */
const retries = new Map<string, () => void>();

function set(next: boolean) {
  if (offline === next) return;
  offline = next;
  for (const listener of listeners) listener();
  if (!next) {
    const pending = [...retries.values()];
    retries.clear();
    for (const retry of pending) retry();
  }
}

export const markOffline = () => set(true);
export const markOnline = () => set(false);
export const isOffline = () => offline;

/** The save to run again once a pull confirms the connection is back. */
export function retryWhenOnline(key: string, save: () => void): void {
  retries.set(key, save);
}

export function subscribeConnection(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useOffline(): boolean {
  return useSyncExternalStore(subscribeConnection, isOffline, () => false);
}

/** A server action that never reached the server (no network): the app went read-only. */
export class OfflineError extends Error {
  constructor() {
    super("You're offline: Noter is reading only");
    this.name = "OfflineError";
  }
}

if (typeof window !== "undefined") window.addEventListener("offline", markOffline);
