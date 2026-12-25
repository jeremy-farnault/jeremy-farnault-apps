"use client";

import { type ActionResult, unwrap } from "@jf/auth/action";
import { useSyncExternalStore } from "react";
import { OfflineError, markOffline, markOnline } from "./connection";
import { localDb } from "./db";
import { type PullOutcome, createSync } from "./sync";

// The page's one store and one sync, and what the screens need to know about them.

let sync: ReturnType<typeof createSync> | undefined;
let firstPullSettled = false;
const listeners = new Set<() => void>();

/** Pulls now (one at a time). The first pull to settle, whatever its outcome, is remembered. */
export async function pullNow(): Promise<PullOutcome> {
  sync ??= createSync(localDb());
  const outcome = await sync.pull();
  if (outcome === "synced") markOnline();
  else if (outcome === "offline" || outcome === "failed") markOffline();
  if (!firstPullSettled) {
    firstPullSettled = true;
    for (const listener of listeners) listener();
  }
  return outcome;
}

/**
 * Whether this page has finished one pull. Until then a note or folder missing from the store
 * may only be not yet synced, so "not found" waits for it.
 */
export function useFirstPullSettled(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => firstPullSettled,
    () => false
  );
}

/**
 * Runs a server action and returns its value, like `unwrap`. A call that never reached the
 * server (no network) turns the app read-only and throws `OfflineError`.
 */
export async function send<T>(result: Promise<ActionResult<T>>): Promise<T> {
  let settled: ActionResult<T>;
  try {
    settled = await result;
  } catch {
    markOffline();
    throw new OfflineError();
  }
  return unwrap(settled);
}

/**
 * Runs a server action and brings the store up to date with what it changed, so the screens
 * (which read the store) show it. Throws the action's error, like `unwrap`.
 */
export async function write<T>(result: Promise<ActionResult<T>>): Promise<T> {
  const value = await send(result);
  await pullNow();
  return value;
}

/**
 * A pull once the current effects are done: when a note closes, its editor's cleanup unmarks
 * it first, so the pull takes its last saved text.
 */
export function refreshLocal(): void {
  setTimeout(() => void pullNow(), 0);
}
