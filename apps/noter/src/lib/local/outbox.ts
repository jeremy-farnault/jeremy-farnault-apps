import type { Op } from "../sync-protocol";
import type { NoterLocalDb, OutboxEntity, OutboxItem } from "./db";

// The outbox: changes made on the device, kept until the server has them (Local First phase 3).
// Nothing here talks to the network: `flush.ts` sends them.

/** Ops that only set values: a newer one of the same kind replaces a waiting one. */
const UPDATE_CLASS = new Set<Op["type"]>([
  "note.update",
  "note.setPinned",
  "folder.rename",
  "folder.setColor",
  "reminder.update",
]);

export function entityOf(op: Op): OutboxEntity {
  return op.type.slice(0, op.type.indexOf(".")) as OutboxEntity;
}

/** A newer op of the same kind, folded into the waiting one (a reminder's fields merge). */
function coalesce(older: Op, newer: Op): Op {
  if (older.type === "reminder.update" && newer.type === "reminder.update") {
    return { ...newer, fields: { ...older.fields, ...newer.fields } };
  }
  return newer;
}

/**
 * Queues a change, in the same transaction as the caller's local write when called inside one.
 * When the newest queued change for the same row is a waiting one of the same kind (two edits
 * of a note's text, two renames), the new one replaces it: twenty keystrokes send one update.
 * Never across a move, an archive, a create or a delete, never into one already on its way, and
 * never across a later create of any row: a note's body that names a reminder must reach the
 * server after the reminder's create, not jump ahead of it.
 */
export async function enqueue(db: NoterLocalDb, op: Op, now = Date.now()): Promise<OutboxItem> {
  return db.transaction("rw", db.outbox, async () => {
    const entityId = op.id;
    const newest = await db.outbox.where("entityId").equals(entityId).reverse().sortBy("seq");
    const last = newest[0];
    if (
      last &&
      last.status === "pending" &&
      last.op.type === op.type &&
      UPDATE_CLASS.has(op.type) &&
      !(await createdSince(db, last.seq ?? 0))
    ) {
      const merged = { ...last, op: coalesce(last.op, op) };
      await db.outbox.put(merged);
      return merged;
    }
    const item: OutboxItem = {
      opId: crypto.randomUUID(),
      entity: entityOf(op),
      entityId,
      op,
      status: "pending",
      attempts: 0,
      nextAttemptAt: 0,
      createdAt: now,
    };
    const seq = await db.outbox.add(item);
    return seq === undefined ? item : { ...item, seq };
  });
}

/** Whether any row was created by an op queued after `seq`. */
async function createdSince(db: NoterLocalDb, seq: number): Promise<boolean> {
  const later = await db.outbox.where("seq").above(seq).toArray();
  return later.some((item) => item.op.type.endsWith(".create"));
}

export type OutboxCounts = { pending: number; failed: number };

export async function outboxCounts(db: NoterLocalDb): Promise<OutboxCounts> {
  const [pending, inflight, failed] = await Promise.all([
    db.outbox.where("status").equals("pending").count(),
    db.outbox.where("status").equals("inflight").count(),
    db.outbox.where("status").equals("failed").count(),
  ]);
  return { pending: pending + inflight, failed };
}

/** The rows with a change still queued: syncs leave them alone, the device's copy is newer. */
export async function queuedEntityIds(db: NoterLocalDb): Promise<Set<string>> {
  return new Set((await db.outbox.orderBy("entityId").uniqueKeys()) as string[]);
}

/** A row's refused changes, sent again. */
export async function retryEntity(db: NoterLocalDb, entityId: string): Promise<void> {
  await db.outbox
    .where("entityId")
    .equals(entityId)
    .modify((item, ref) => {
      if (item.status !== "failed") return;
      const { lastError: _, ...rest } = item;
      ref.value = { ...rest, status: "pending", attempts: 0, nextAttemptAt: 0 };
    });
}

/**
 * Drops every queued change of a row. The caller then pulls again from scratch, so the device's
 * copy of the row goes back to the server's.
 */
export async function discardEntity(db: NoterLocalDb, entityId: string): Promise<void> {
  await db.transaction("rw", [db.outbox, db.meta], async () => {
    await db.outbox.where("entityId").equals(entityId).delete();
    // A full pull next: it overwrites the row with the server's (or drops it if it never got there).
    await db.meta.delete("syncCursor");
    await db.meta.delete("manifestHash");
  });
}

/** Someone else signs in: the previous user's unsent changes are set aside, never dropped. */
export async function quarantineOutbox(db: NoterLocalDb, userId: string | null, now = Date.now()) {
  await db.transaction("rw", [db.outbox, db.outboxQuarantine], async () => {
    const items = await db.outbox.toArray();
    if (items.length === 0) return;
    await db.outboxQuarantine.bulkAdd(
      items.map(({ seq: _seq, ...item }) => ({ ...item, userId, quarantinedAt: now }))
    );
    await db.outbox.clear();
  });
}
