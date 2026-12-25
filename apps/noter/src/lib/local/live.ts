"use client";

import { type ActionResult, unwrap } from "@jf/auth/action";
import { useLiveQuery } from "dexie-react-hooks";
import { useSyncExternalStore } from "react";
import type { Op } from "../sync-protocol";
import { OfflineError, markOffline, markOnline } from "./connection";
import { localDb } from "./db";
import { createFlusher } from "./flush";
import { type OutboxCounts, enqueue, outboxCounts } from "./outbox";
import { type PullOutcome, createSync } from "./sync";

// The page's one store and one sync, and what the screens need to know about them.

let sync: ReturnType<typeof createSync> | undefined;
let firstPullSettled = false;
const listeners = new Set<() => void>();

/** Pulls now (one at a time). The first pull to settle, whatever its outcome, is remembered. */
export async function pullNow(): Promise<PullOutcome> {
  sync ??= createSync(localDb());
  const outcome = await sync.pull();
  if (outcome === "synced") {
    markOnline();
    void askToKeepStore();
  } else if (outcome === "offline" || outcome === "failed") markOffline();
  else if (outcome === "upgrade-required") void upgradeAndReload();
  else if (outcome === "signed-out") rejectAuth();
  if (!firstPullSettled) {
    firstPullSettled = true;
    for (const listener of listeners) listener();
  }
  return outcome;
}

/**
 * After the first good sync, asks the browser to keep the store when space runs low (Safari
 * otherwise clears a site's storage after about a week unused). Asked once; the answer is kept.
 */
async function askToKeepStore(): Promise<void> {
  const db = localDb();
  if ((await db.getMeta("storagePersisted")) !== undefined) return;
  const persisted = (await navigator.storage?.persist?.().catch(() => false)) ?? false;
  await db.setMeta("storagePersisted", persisted);
}

const UPGRADE_KEY = "noter.upgradeAt";
const UPGRADE_EVERY_MS = 60_000;

/**
 * The server speaks a newer sync protocol than this page's code: fetch the new worker, let it
 * take over, and reload into the new build. At most once a minute, so a server that keeps
 * asking can't loop the page.
 */
async function upgradeAndReload(): Promise<void> {
  const last = Number(sessionStorage.getItem(UPGRADE_KEY) ?? 0);
  if (Date.now() - last < UPGRADE_EVERY_MS) return;
  sessionStorage.setItem(UPGRADE_KEY, String(Date.now()));
  const reg = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
  await reg?.update().catch(() => {});
  const waiting = reg?.waiting ?? reg?.installing;
  if (waiting && navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener("controllerchange", () => window.location.reload(), {
      once: true,
    });
    waiting.postMessage({ type: "SKIP_WAITING" });
    // Reload anyway if the handover doesn't come.
    setTimeout(() => window.location.reload(), 5_000);
    return;
  }
  window.location.reload();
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

// ─── The outbox (Local First phase 3) ────────────────────────────────────────

let flusher: ReturnType<typeof createFlusher> | undefined;

function theFlusher() {
  flusher ??= createFlusher(localDb(), {
    onAuthRejected: rejectAuth,
    onUpgradeRequired: () => void upgradeAndReload(),
    // Another account signed in: the pull sees it, sets these changes aside and starts over.
    onWrongUser: () => void pullNow(),
  });
  return flusher;
}

/** Sends the outbox's due changes (one flush at a time, one tab at a time). */
export function flushNow() {
  return theFlusher().flush();
}

/**
 * Queues a change for the server and, when the browser thinks it's online, tries to send it
 * at once. Offline it waits for the next trigger (back online, back in the app, 30 s).
 */
export async function enqueueOp(op: Op): Promise<void> {
  await enqueue(localDb(), op);
  if (navigator.onLine) void flushNow();
}

const NO_COUNTS: OutboxCounts = { pending: 0, failed: 0 };

/** Changes waiting to be sent, and changes the server refused, live. */
export function useOutboxCounts(): OutboxCounts {
  return useLiveQuery(() => outboxCounts(localDb()), []) ?? NO_COUNTS;
}

// ─── Signed out under our feet ───────────────────────────────────────────────

let authRejected = false;
const authListeners = new Set<() => void>();

/** The server said nobody is signed in (a pull, a push or the session check): the gate acts. */
export function rejectAuth(): void {
  if (authRejected) return;
  authRejected = true;
  for (const listener of authListeners) listener();
}

export function useAuthRejected(): boolean {
  return useSyncExternalStore(
    (listener) => {
      authListeners.add(listener);
      return () => authListeners.delete(listener);
    },
    () => authRejected,
    () => false
  );
}
