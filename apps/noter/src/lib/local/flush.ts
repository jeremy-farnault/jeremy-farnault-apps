import Dexie from "dexie";
import { type Envelope, type OpResult, SYNC_PROTOCOL_VERSION } from "../sync-protocol";
import type { NoterLocalDb, OutboxItem } from "./db";
import { applyPushedRows } from "./sync";

// Sends the outbox to the server (POST /api/sync/push), strictly in order, one batch at a time
// (Local First ticket 18). Nothing is dropped without the server's word: an op leaves the
// outbox only when the server applied it, or said its row no longer exists.

export const BATCH_SIZE = 100;
const BASE_DELAY_MS = 30_000;
const MAX_DELAY_MS = 5 * 60_000;
const BLOCKED = "Waiting on an earlier change that couldn't be saved";

export type FlushOutcome =
  /** Nothing due, or everything sent. */
  | "done"
  /** No answer: the queue waits (`nextAttemptAt`) and tries again. */
  | "backoff"
  /** Signed out: paused until the page signs in again. Nothing counted, nothing dropped. */
  | "auth"
  /** The server speaks a newer protocol: the page must update first. */
  | "upgrade"
  /** Another tab is flushing. */
  | "busy"
  /** The changes belong to another account than the one signed in, or to nobody known yet. */
  | "wrong-user";

export type FlushDeps = {
  post: (body: { v: number; userId: string; ops: Envelope[] }) => Promise<Response>;
  now?: () => number;
  random?: () => number;
  onAuthRejected?: () => void;
  onUpgradeRequired?: () => void;
  /** The server says the changes aren't the signed-in account's: a pull sorts it out. */
  onWrongUser?: () => void;
};

const browserPost: FlushDeps["post"] = (body) =>
  fetch("/api/sync/push", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    credentials: "same-origin",
  });

/** The wait before retrying after `attempts` failures: 30 s doubling to 5 min, jittered. */
export function backoffMs(attempts: number, random: () => number = Math.random): number {
  const delay = Math.min(BASE_DELAY_MS * 2 ** Math.max(0, attempts - 1), MAX_DELAY_MS);
  return Math.round(delay * (0.5 + random() / 2));
}

/** One tab at a time: the Web Locks API where there is one. */
async function exclusively<T>(fn: () => Promise<T>, busy: T): Promise<T> {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  if (!locks) return fn();
  return locks.request("noter-outbox", { ifAvailable: true }, (lock) => (lock ? fn() : busy));
}

export function createFlusher(db: NoterLocalDb, deps: Partial<FlushDeps> = {}) {
  const post = deps.post ?? browserPost;
  const now = deps.now ?? Date.now;
  const random = deps.random ?? Math.random;
  let running: Promise<FlushOutcome> | null = null;
  let authPaused = false;

  /** Back to pending, as they were: `skipped` ops and 401s don't count as attempts. */
  async function release(items: OutboxItem[]) {
    await db.outbox.bulkPut(items.map((item) => ({ ...item, status: "pending" as const })));
  }

  /** Back to pending after a failure worth retrying, waiting longer each time. */
  async function backOff(items: OutboxItem[]) {
    const attempts = (items[0]?.attempts ?? 0) + 1;
    const nextAttemptAt = now() + backoffMs(attempts, random);
    await db.outbox.bulkPut(
      items.map((item) => ({
        ...item,
        status: "pending" as const,
        attempts: item.attempts + 1,
        nextAttemptAt,
      }))
    );
  }

  /** Changes queued behind one that was refused wait with it, so their order holds. */
  async function holdBehindFailures() {
    const failed = await db.outbox.where("status").equals("failed").toArray();
    if (failed.length === 0) return;
    const firstFailed = new Map<string, number>();
    for (const item of failed) {
      const seq = item.seq ?? 0;
      firstFailed.set(item.entityId, Math.min(firstFailed.get(item.entityId) ?? seq, seq));
    }
    await db.outbox
      .where("status")
      .equals("pending")
      .modify((item) => {
        const after = firstFailed.get(item.entityId);
        if (after !== undefined && (item.seq ?? 0) > after) {
          item.status = "failed";
          item.lastError = BLOCKED;
        }
      });
  }

  /** The waiting ops in order, the first batch of them that is due (all of them when forced). */
  async function nextBatch(force: boolean): Promise<OutboxItem[] | "backoff"> {
    const pending = await db.outbox
      .where("[status+seq]")
      .between(["pending", Dexie.minKey], ["pending", Dexie.maxKey])
      .limit(BATCH_SIZE)
      .toArray();
    const first = pending[0];
    if (!first) return [];
    if (!force && first.nextAttemptAt > now()) return "backoff";
    const due: OutboxItem[] = [];
    for (const item of pending) {
      if (!force && item.nextAttemptAt > now()) break;
      due.push(item);
    }
    return due;
  }

  /** The server's answer, op by op, in order. Returns false when the queue must wait. */
  async function settle(batch: OutboxItem[], results: OpResult[]): Promise<boolean> {
    const refused = new Set<string>();
    for (const [index, item] of batch.entries()) {
      const result = results[index];
      if (!result || result.opId !== item.opId || result.status === "skipped") {
        await release(batch.slice(index));
        return false;
      }
      if (result.status === "failed" && !result.permanent) {
        await backOff(batch.slice(index));
        return false;
      }
      await db.transaction("rw", [db.outbox, db.folders, db.notes, db.reminders], async () => {
        if (result.status === "ok") {
          await db.outbox.delete(item.seq ?? -1);
          await applyPushedRows(db, result.rows);
        } else if (result.gone && !refused.has(item.entityId)) {
          // Its row was deleted elsewhere: nothing left to save. The next pull drops it here.
          await db.outbox.delete(item.seq ?? -1);
        } else {
          refused.add(item.entityId);
          await db.outbox.put({
            ...item,
            status: "failed",
            lastError: result.gone ? BLOCKED : result.error,
          });
        }
      });
    }
    return true;
  }

  async function drain(forced: boolean): Promise<FlushOutcome> {
    // Only the first batch skips the backoff: a failure in it sets a new one to respect.
    let force = forced;
    if (authPaused) return "auth";
    // Whose changes these are: the account the device last synced. Unknown before a first pull.
    const userId = await db.getMeta("userId");
    if (!userId) return "wrong-user";
    // Ops left in flight by a page that closed mid-push go back in line (we hold the lock).
    await db.outbox.where("status").equals("inflight").modify({ status: "pending" });
    for (;;) {
      await holdBehindFailures();
      const batch = await nextBatch(force);
      force = false;
      if (batch === "backoff") return "backoff";
      if (batch.length === 0) return "done";
      await db.outbox.bulkPut(batch.map((item) => ({ ...item, status: "inflight" as const })));

      let res: Response;
      try {
        res = await post({
          v: SYNC_PROTOCOL_VERSION,
          userId,
          ops: batch.map(({ opId, op, createdAt }) => ({
            opId,
            op,
            clientAt: new Date(createdAt).toISOString(),
          })),
        });
      } catch {
        await backOff(batch);
        return "backoff";
      }
      if (res.status === 401) {
        await release(batch);
        authPaused = true;
        deps.onAuthRejected?.();
        return "auth";
      }
      if (res.status === 409) {
        const body = (await res.json().catch(() => null)) as {
          upgradeRequired?: boolean;
          wrongUser?: boolean;
        } | null;
        if (body?.upgradeRequired) {
          await release(batch);
          deps.onUpgradeRequired?.();
          return "upgrade";
        }
        if (body?.wrongUser) {
          await release(batch);
          deps.onWrongUser?.();
          return "wrong-user";
        }
      }
      if (!res.ok) {
        // 5xx, 429, or a body the server refused: wait and try again, in order.
        await backOff(batch);
        return "backoff";
      }
      const results = (await res.json().catch(() => null)) as OpResult[] | null;
      if (!Array.isArray(results)) {
        await backOff(batch);
        return "backoff";
      }
      if (!(await settle(batch, results))) return "backoff";
    }
  }

  return {
    /**
     * Sends what's due; `force` sends the waiting ops now even mid-backoff (back online, back
     * in the app). One flush at a time: a call while one runs gets its result.
     */
    flush(force = false): Promise<FlushOutcome> {
      running ??= exclusively(() => drain(force), "busy" as FlushOutcome).finally(() => {
        running = null;
      });
      return running;
    },
    /** After signing in again: the paused queue may go. */
    resume() {
      authPaused = false;
    },
    get paused() {
      return authPaused;
    },
  };
}
