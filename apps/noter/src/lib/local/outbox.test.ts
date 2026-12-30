// @vitest-environment node
import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { id, testDb } from "../../test/pglite";
import { pushOps } from "../server/push";
import type { Envelope, Op, OpResult } from "../sync-protocol";
import { NoterLocalDb } from "./db";
import { type FlushDeps, backoffMs, createFlusher } from "./flush";
import { discardEntity, enqueue, outboxCounts, quarantineOutbox, retryEntity } from "./outbox";

let db: NoterLocalDb;
let name: string;
let k = 0;
beforeEach(async () => {
  name = `outbox-${k++}`;
  db = new NoterLocalDb(name);
  await db.setMeta("userId", "me");
});
afterEach(async () => {
  db.close();
  await Dexie.delete(name);
});

const update = (n: number, title: string): Op => ({
  type: "note.update",
  id: id(n),
  title,
  body: null,
  backgroundColor: "var(--surface-100)",
});
const createNote = (n: number, parentFolderId: string | null = null): Op => ({
  type: "note.create",
  id: id(n),
  parentFolderId,
  title: `Note ${n}`,
  body: null,
  backgroundColor: "var(--surface-100)",
});
const pending = async () => (await db.outbox.orderBy("seq").toArray()).map((i) => i.op.type);

/** A server that answers with what each test says, recording every batch. */
function scripted(...answers: (Response | ((ops: Envelope[]) => Response))[]) {
  const batches: Envelope[][] = [];
  const post: FlushDeps["post"] = async ({ ops }) => {
    batches.push(ops);
    const next = answers.shift();
    if (!next) throw new Error("no answer queued");
    return typeof next === "function" ? next(ops) : next;
  };
  return { post, batches };
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const allOk = (ops: Envelope[]) =>
  json(ops.map((e): OpResult => ({ opId: e.opId, status: "ok", rows: {} })));

describe("enqueue", () => {
  it("collapses rapid updates of a note into one waiting op", async () => {
    for (let i = 0; i < 20; i++) await enqueue(db, update(1, `v${i}`));
    const items = await db.outbox.toArray();
    expect(items).toHaveLength(1);
    expect(items[0]?.op).toMatchObject({ title: "v19" });
  });

  it("never collapses across a move, nor into an op already on its way", async () => {
    await enqueue(db, update(1, "a"));
    await enqueue(db, { type: "note.move", id: id(1), parentFolderId: null });
    await enqueue(db, update(1, "b"));
    expect(await pending()).toEqual(["note.update", "note.move", "note.update"]);
    await db.outbox.toCollection().modify({ status: "inflight" });
    await enqueue(db, update(1, "c"));
    expect(await db.outbox.count()).toBe(4);
  });

  it("never folds a body edit across a reminder created after it", async () => {
    await enqueue(db, update(1, "before"));
    await enqueue(db, {
      type: "reminder.create",
      id: id(5),
      noteId: id(1),
      blockId: "b",
      title: "Call",
      scheduledAt: "2026-12-27T09:00:00.000Z",
      repeatRule: "NONE",
    });
    await enqueue(db, update(1, "with the reminder"));
    await enqueue(db, update(1, "and more"));
    const items = await db.outbox.orderBy("seq").toArray();
    expect(items.map((i) => [i.op.type, "title" in i.op ? i.op.title : null])).toEqual([
      ["note.update", "before"],
      ["reminder.create", "Call"],
      ["note.update", "and more"],
    ]);
  });

  it("merges a reminder's fields", async () => {
    await enqueue(db, { type: "reminder.update", id: id(5), fields: { title: "Call" } });
    await enqueue(db, { type: "reminder.update", id: id(5), fields: { isDone: true } });
    const [item] = await db.outbox.toArray();
    expect(item?.op).toMatchObject({ fields: { title: "Call", isDone: true } });
  });

  it("survives a reload: a fresh store over the same database keeps the order", async () => {
    await enqueue(db, createNote(1));
    await enqueue(db, update(1, "after"));
    db.close();
    const reopened = new NoterLocalDb(name);
    expect((await reopened.outbox.orderBy("seq").toArray()).map((i) => i.op.type)).toEqual([
      "note.create",
      "note.update",
    ]);
    reopened.close();
    db = new NoterLocalDb(name);
  });
});

describe("flush against the real push handler", () => {
  let server: Awaited<ReturnType<typeof testDb>>;
  beforeAll(async () => {
    server = await testDb();
  }, 60_000);

  it("create → move → archive → delete replays in order and converges", async () => {
    await enqueue(db, {
      type: "folder.create",
      id: id(1),
      parentFolderId: null,
      name: "Work",
      color: null,
    });
    await enqueue(db, createNote(10, id(1)));
    await enqueue(db, { type: "note.move", id: id(10), parentFolderId: null });
    await enqueue(db, {
      type: "note.setArchived",
      id: id(10),
      archivedAt: "2026-12-25T10:00:00.000Z",
    });
    await enqueue(db, createNote(11));
    await enqueue(db, { type: "note.delete", id: id(10) });
    const flusher = createFlusher(db, {
      post: async ({ userId, ops }) => json(await pushOps(userId, ops, server)),
    });
    expect(await flusher.flush()).toBe("done");
    expect(await db.outbox.count()).toBe(0);
    expect((await db.folders.toArray()).map((f) => f.name)).toEqual(["Work"]);
    expect((await db.notes.toArray()).map((n) => n.id)).toEqual([id(11)]);
    const serverNotes = await server.query.notes.findMany();
    expect(serverNotes.map((n) => n.id)).toEqual([id(11)]);
  });
});

describe("flush failures", () => {
  it("a 401 pauses: nothing counted, nothing dropped, the next flush waits", async () => {
    await enqueue(db, createNote(1));
    await enqueue(db, update(1, "x"));
    const onAuthRejected = vi.fn();
    const server = scripted(json({ error: "Unauthorized" }, 401));
    const flusher = createFlusher(db, { post: server.post, onAuthRejected });
    expect(await flusher.flush()).toBe("auth");
    expect(await flusher.flush()).toBe("auth");
    expect(server.batches).toHaveLength(1);
    expect(onAuthRejected).toHaveBeenCalledOnce();
    const items = await db.outbox.orderBy("seq").toArray();
    expect(items.map((i) => [i.status, i.attempts])).toEqual([
      ["pending", 0],
      ["pending", 0],
    ]);
  });

  it("a 5xx backs off, then sends the same ops in the same order", async () => {
    const clock = 1_000_000;
    await enqueue(db, createNote(1));
    await enqueue(db, createNote(2));
    const server = scripted(json({ error: "down" }, 503), allOk);
    const flusher = createFlusher(db, { post: server.post, now: () => clock, random: () => 1 });
    expect(await flusher.flush()).toBe("backoff");
    const waiting = await db.outbox.orderBy("seq").toArray();
    expect(waiting.map((i) => i.attempts)).toEqual([1, 1]);
    expect(waiting[0]?.nextAttemptAt).toBe(clock + 30_000);
    expect(await flusher.flush()).toBe("backoff");
    expect(server.batches).toHaveLength(1);
    // Back online: a forced flush doesn't wait for the backoff.
    expect(await flusher.flush(true)).toBe("done");
    expect(server.batches[1]?.map((e) => e.op.id)).toEqual([id(1), id(2)]);
    expect(server.batches[1]?.map((e) => e.opId)).toEqual(server.batches[0]?.map((e) => e.opId));
  });

  it("a network error backs off too", async () => {
    await enqueue(db, createNote(1));
    const flusher = createFlusher(db, {
      post: () => Promise.reject(new TypeError("Failed to fetch")),
    });
    expect(await flusher.flush()).toBe("backoff");
    expect((await db.outbox.toArray())[0]).toMatchObject({ status: "pending", attempts: 1 });
  });

  it("a refused op is kept as failed, the ops behind it still go, and its row's later ops wait with it", async () => {
    await enqueue(db, createNote(1));
    await enqueue(db, createNote(2));
    await enqueue(db, update(1, "later"));
    const server = scripted((ops) =>
      json([
        { opId: ops[0]?.opId, status: "failed", permanent: true, error: "Folder not found" },
        { opId: ops[1]?.opId, status: "ok", rows: {} },
        {
          opId: ops[2]?.opId,
          status: "failed",
          permanent: true,
          error: "Note not found",
          gone: true,
        },
      ])
    );
    const flusher = createFlusher(db, { post: server.post });
    expect(await flusher.flush()).toBe("done");
    const left = await db.outbox.orderBy("seq").toArray();
    expect(left.map((i) => [i.op.type, i.status, i.lastError])).toEqual([
      ["note.create", "failed", "Folder not found"],
      ["note.update", "failed", "Waiting on an earlier change that couldn't be saved"],
    ]);
    expect(await outboxCounts(db)).toEqual({ pending: 0, failed: 2 });

    // Retry sends both again, in order.
    await retryEntity(db, id(1));
    const again = scripted(allOk);
    expect(await createFlusher(db, { post: again.post }).flush()).toBe("done");
    expect(again.batches[0]?.map((e) => e.op.type)).toEqual(["note.create", "note.update"]);
    expect(await db.outbox.count()).toBe(0);
  });

  it("an update whose note was deleted elsewhere leaves the outbox", async () => {
    await enqueue(db, update(1, "x"));
    const server = scripted((ops) =>
      json([
        {
          opId: ops[0]?.opId,
          status: "failed",
          permanent: true,
          error: "Note not found",
          gone: true,
        },
      ])
    );
    expect(await createFlusher(db, { post: server.post }).flush()).toBe("done");
    expect(await db.outbox.count()).toBe(0);
  });

  it("a retryable failure mid-batch keeps the rest in line", async () => {
    await enqueue(db, createNote(1));
    await enqueue(db, createNote(2));
    await enqueue(db, createNote(3));
    const server = scripted((ops) =>
      json([
        { opId: ops[0]?.opId, status: "ok", rows: {} },
        { opId: ops[1]?.opId, status: "failed", permanent: false, error: "try again" },
        { opId: ops[2]?.opId, status: "skipped" },
      ])
    );
    expect(await createFlusher(db, { post: server.post }).flush()).toBe("backoff");
    const left = await db.outbox.orderBy("seq").toArray();
    expect(left.map((i) => [i.op.id, i.status, i.attempts])).toEqual([
      [id(2), "pending", 1],
      [id(3), "pending", 1],
    ]);
  });

  it("sends nothing before the device knows whose changes these are", async () => {
    await db.meta.delete("userId");
    await enqueue(db, createNote(1));
    const server = scripted(allOk);
    expect(await createFlusher(db, { post: server.post }).flush()).toBe("wrong-user");
    expect(server.batches).toHaveLength(0);
  });

  it("another account signed in: nothing saved, nothing counted, a pull is asked for", async () => {
    await enqueue(db, createNote(1));
    const onWrongUser = vi.fn();
    const server = scripted(json({ wrongUser: true }, 409));
    const flusher = createFlusher(db, { post: server.post, onWrongUser });
    expect(await flusher.flush()).toBe("wrong-user");
    expect(server.batches[0]?.length).toBe(1);
    expect(onWrongUser).toHaveBeenCalledOnce();
    expect((await db.outbox.toArray())[0]).toMatchObject({ status: "pending", attempts: 0 });
  });

  it("a page that closed mid-push leaves nothing stuck in flight", async () => {
    await enqueue(db, createNote(1));
    await db.outbox.toCollection().modify({ status: "inflight" });
    const server = scripted(allOk);
    expect(await createFlusher(db, { post: server.post }).flush()).toBe("done");
    expect(server.batches).toHaveLength(1);
  });
});

describe("keeping unsent changes", () => {
  it("wipe leaves the outbox; another user's changes go to the quarantine, not away", async () => {
    await enqueue(db, createNote(1));
    await db.wipe();
    expect(await db.outbox.count()).toBe(1);
    await quarantineOutbox(db, "me");
    expect(await db.outbox.count()).toBe(0);
    expect((await db.outboxQuarantine.toArray())[0]).toMatchObject({
      userId: "me",
      entityId: id(1),
    });
  });

  it("discard drops a row's changes and asks for a full pull", async () => {
    await db.setMeta("syncCursor", "2026-12-25T00:00:00.000Z");
    await enqueue(db, createNote(1));
    await enqueue(db, createNote(2));
    await discardEntity(db, id(1));
    expect((await db.outbox.toArray()).map((i) => i.entityId)).toEqual([id(2)]);
    expect(await db.getMeta("syncCursor")).toBeUndefined();
  });
});

describe("the store's upgrade to version 2", () => {
  it("keeps the rows a version 1 device holds", async () => {
    const legacyName = `legacy-${k++}`;
    const v1 = new Dexie(legacyName);
    v1.version(1).stores({
      folders: "id, parentFolderId, updatedAt",
      notes: "id, parentFolderId, updatedAt",
      reminders: "id, noteId, scheduledAt, [noteId+blockId]",
      meta: "key",
    });
    await v1.table("notes").put({ id: "n1", title: "Kept", parentFolderId: null });
    await v1.table("meta").put({ key: "syncCursor", value: "2026-12-24T00:00:00.000Z" });
    v1.close();

    const upgraded = new NoterLocalDb(legacyName);
    expect((await upgraded.notes.get("n1"))?.title).toBe("Kept");
    // Version 4 drops the cursor once, so the device's next pull is a full one.
    expect(await upgraded.getMeta("syncCursor")).toBeUndefined();
    expect(await upgraded.outbox.count()).toBe(0);
    upgraded.close();
    await Dexie.delete(legacyName);
  });
});

describe("backoffMs", () => {
  it("doubles from 30 s to at most 5 min, jittered between half and all of it", () => {
    expect(backoffMs(1, () => 1)).toBe(30_000);
    expect(backoffMs(2, () => 1)).toBe(60_000);
    expect(backoffMs(10, () => 1)).toBe(300_000);
    expect(backoffMs(1, () => 0)).toBe(15_000);
  });
});
