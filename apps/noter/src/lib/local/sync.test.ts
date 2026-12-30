// @vitest-environment node
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FolderDto, NoteDto, PullResponse, ReminderDto } from "../sync-protocol";
import { NoterLocalDb } from "./db";
import { markNoteOpen } from "./open-notes";
import { localArchived, localCrumbs, localFolderContents } from "./queries";
import { type PullFetcher, createSync, cursorAfter } from "./sync";

const iso = (day: number) => new Date(Date.UTC(2026, 11, day, 12)).toISOString();

const folder = (id: string, over: Partial<FolderDto> = {}): FolderDto => ({
  id,
  userId: "me",
  parentFolderId: null,
  name: id,
  color: null,
  archivedAt: null,
  createdAt: iso(1),
  updatedAt: iso(1),
  ...over,
});

const note = (id: string, over: Partial<NoteDto> = {}): NoteDto => ({
  id,
  userId: "me",
  parentFolderId: null,
  title: id,
  body: null,
  backgroundColor: null,
  archivedAt: null,
  pinned: false,
  createdAt: iso(1),
  updatedAt: iso(1),
  ...over,
});

const reminder = (id: string, noteId: string): ReminderDto => ({
  id,
  userId: "me",
  noteId,
  blockId: `block-${id}`,
  title: id,
  scheduledAt: iso(25),
  repeatRule: "NONE",
  firedAt: null,
  isDone: false,
  createdAt: iso(1),
  updatedAt: iso(1),
});

function response(over: Partial<PullResponse>): PullResponse {
  return {
    now: iso(24),
    userId: "me",
    folders: [],
    notes: [],
    reminders: [],
    manifest: { hash: "h1" },
    ...over,
  };
}

/** A server that answers with the queued responses, and records each query. */
function fakeServer() {
  const queue: (PullResponse | number | "offline")[] = [];
  const queries: URLSearchParams[] = [];
  const fetcher: PullFetcher = async (query) => {
    queries.push(query);
    const next = queue.shift();
    if (next === undefined) throw new Error("no response queued");
    if (next === "offline") throw new TypeError("Failed to fetch");
    if (typeof next === "number") return new Response("{}", { status: next });
    return new Response(JSON.stringify(next), { status: 200 });
  };
  return { queue, queries, fetcher };
}

let db: NoterLocalDb;
let n = 0;
beforeEach(() => {
  db = new NoterLocalDb(`test-${n++}`);
});
afterEach(async () => {
  await db.delete();
});

describe("pull", () => {
  it("hydrates the store, Dates and search text included, and keeps the cursor", async () => {
    const server = fakeServer();
    server.queue.push(
      response({
        folders: [folder("work")],
        notes: [note("n1", { title: "Crème brûlée", parentFolderId: "work" })],
        reminders: [reminder("r1", "n1")],
        manifest: { hash: "h1", ids: { folders: ["work"], notes: ["n1"], reminders: ["r1"] } },
      })
    );
    const sync = createSync(db, server.fetcher);

    expect(await sync.pull()).toBe("synced");
    const stored = await db.notes.get("n1");
    expect(stored?.updatedAt).toBeInstanceOf(Date);
    expect(stored?.updatedAt.toISOString()).toBe(iso(1));
    expect(stored?.searchText).toContain("creme brulee");
    expect((await db.reminders.get("r1"))?.scheduledAt).toBeInstanceOf(Date);
    expect(await db.getMeta("syncCursor")).toBe(iso(24));
    expect(await db.getMeta("manifestHash")).toBe("h1");
    expect(await db.getMeta("userId")).toBe("me");
    expect(server.queries[0]?.get("since")).toBeNull();
  });

  it("sends the cursor and hash next time, and upserts the delta", async () => {
    const server = fakeServer();
    server.queue.push(
      response({ notes: [note("n1"), note("n2")] }),
      response({ now: iso(25), notes: [note("n2", { title: "Renamed", updatedAt: iso(25) })] })
    );
    const sync = createSync(db, server.fetcher);
    await sync.pull();
    await sync.pull();

    expect(server.queries[1]?.get("since")).toBe(iso(24));
    expect(server.queries[1]?.get("manifestHash")).toBe("h1");
    expect((await db.notes.get("n2"))?.title).toBe("Renamed");
    expect((await db.notes.get("n1"))?.title).toBe("n1");
  });

  it("drops the rows the manifest no longer lists", async () => {
    const server = fakeServer();
    server.queue.push(
      response({ folders: [folder("a"), folder("b")], notes: [note("n1"), note("n2")] }),
      response({ manifest: { hash: "h2", ids: { folders: ["a"], notes: ["n2"], reminders: [] } } })
    );
    const sync = createSync(db, server.fetcher);
    await sync.pull();
    await sync.pull();

    expect(await db.folders.toCollection().primaryKeys()).toEqual(["a"]);
    expect(await db.notes.toCollection().primaryKeys()).toEqual(["n2"]);
    expect(await db.getMeta("manifestHash")).toBe("h2");
  });

  it("keeps archived rows, for the archive", async () => {
    const server = fakeServer();
    server.queue.push(
      response({
        folders: [folder("old", { archivedAt: iso(20) })],
        notes: [note("gone", { archivedAt: iso(21) }), note("live")],
      })
    );
    await createSync(db, server.fetcher).pull();

    const archived = await localArchived(db);
    expect(archived.notes.map((x) => x.id)).toEqual(["gone"]);
    expect(archived.folders.map((x) => x.id)).toEqual(["old"]);
    expect((await localFolderContents(db, null)).notes.map((x) => x.id)).toEqual(["live"]);
  });

  it("brings again, once it's closed, a note it skipped for being open", async () => {
    const server = fakeServer();
    const edited = note("open", { title: "Edited elsewhere", updatedAt: iso(20) });
    server.queue.push(
      response({ notes: [note("open", { title: "Mine" })] }),
      response({ notes: [edited], now: iso(24) }),
      response({ notes: [edited], now: iso(25) })
    );
    const sync = createSync(db, server.fetcher);
    await sync.pull();
    const close = markNoteOpen("open");
    await sync.pull();
    expect((await db.notes.get("open"))?.title).toBe("Mine");
    expect(await db.getMeta("syncCursor")).toBe(iso(20));
    close();

    await sync.pull();
    expect(server.queries[2]?.get("since")).toBe(iso(20));
    expect((await db.notes.get("open"))?.title).toBe("Edited elsewhere");
    expect(await db.getMeta("syncCursor")).toBe(iso(25));
  });

  it("keeps the server's cursor when nothing was skipped for being open", () => {
    expect(cursorAfter(iso(24), [])).toBe(iso(24));
    expect(cursorAfter(iso(24), [{ updatedAt: iso(26) }])).toBe(iso(24));
  });

  it("never overwrites or drops a note open in an editor", async () => {
    const server = fakeServer();
    server.queue.push(
      response({ notes: [note("open", { title: "Mine" })] }),
      response({ notes: [note("open", { title: "Older from the server" })] }),
      response({ manifest: { hash: "h3", ids: { folders: [], notes: [], reminders: [] } } })
    );
    const sync = createSync(db, server.fetcher);
    await sync.pull();
    const close = markNoteOpen("open");
    await sync.pull();
    expect((await db.notes.get("open"))?.title).toBe("Mine");
    await sync.pull();
    expect(await db.notes.get("open")).toBeDefined();
    close();
  });

  it("wipes the store when signed out", async () => {
    const server = fakeServer();
    server.queue.push(response({ notes: [note("n1")] }), 401);
    const sync = createSync(db, server.fetcher);
    await sync.pull();
    expect(await sync.pull()).toBe("signed-out");
    expect(await db.notes.count()).toBe(0);
    expect(await db.getMeta("syncCursor")).toBeUndefined();
  });

  it("starts over for another user", async () => {
    const server = fakeServer();
    server.queue.push(
      response({ notes: [note("mine")] }),
      response({ userId: "someone", notes: [] }),
      response({ userId: "someone", notes: [note("theirs", { userId: "someone" })] })
    );
    const sync = createSync(db, server.fetcher);
    await sync.pull();
    await sync.pull();

    expect(await db.notes.toCollection().primaryKeys()).toEqual(["theirs"]);
    expect(await db.getMeta("userId")).toBe("someone");
    expect(server.queries[2]?.get("since")).toBeNull();
  });

  it("keeps everything when offline or the server fails", async () => {
    const server = fakeServer();
    server.queue.push(response({ notes: [note("n1")] }), "offline", 500);
    const sync = createSync(db, server.fetcher);
    await sync.pull();
    expect(await sync.pull()).toBe("offline");
    expect(await sync.pull()).toBe("failed");
    expect(await db.notes.count()).toBe(1);
    expect(await db.getMeta("syncCursor")).toBe(iso(24));
  });

  it("runs one pull at a time", async () => {
    const server = fakeServer();
    server.queue.push(response({ notes: [note("n1")] }));
    const sync = createSync(db, server.fetcher);
    const [a, b] = await Promise.all([sync.pull(), sync.pull()]);
    expect([a, b]).toEqual(["synced", "synced"]);
    expect(server.queries).toHaveLength(1);
  });
});

describe("local queries", () => {
  it("builds the breadcrumb from the stored folders", async () => {
    const server = fakeServer();
    server.queue.push(response({ folders: [folder("a"), folder("b", { parentFolderId: "a" })] }));
    await createSync(db, server.fetcher).pull();
    expect((await localCrumbs(db, "b")).map((c) => c.id)).toEqual(["a", "b"]);
  });
});

describe("protocol upgrade", () => {
  it("reports an upgrade the server asks for, and keeps the store", async () => {
    const db = new NoterLocalDb(`test-upgrade-${Date.now()}`);
    const sync = createSync(
      db,
      async () => new Response(JSON.stringify({ upgradeRequired: true }), { status: 409 })
    );
    await db.setMeta("syncCursor", "2026-12-24T00:00:00.000Z");
    expect(await sync.pull()).toBe("upgrade-required");
    expect(await db.getMeta("syncCursor")).toBe("2026-12-24T00:00:00.000Z");
    await db.delete();
  });
});

describe("two devices, one note (ticket 22)", () => {
  async function editedOffline() {
    const server = fakeServer();
    const sync = createSync(db, server.fetcher);
    server.queue.push(response({ notes: [note("n1", { title: "Base" })] }));
    await sync.pull();
    await db.setMeta("userId", "me");
    // This device's edit, waiting in the outbox (as mutations.updateNote leaves it).
    await db.notes.update("n1", {
      title: "Mine",
      backgroundColor: "c",
      updatedAt: new Date(iso(10)),
    });
    await db.outbox.add({
      opId: "op-1",
      entity: "note",
      entityId: "n1",
      op: { type: "note.update", id: "n1", title: "Mine", body: null, backgroundColor: "c" },
      status: "pending",
      attempts: 0,
      nextAttemptAt: 0,
      createdAt: Date.parse(iso(10)),
    });
    return { server, sync };
  }

  it("keeps the device's edit and sets the newer server version aside, once", async () => {
    const { server, sync } = await editedOffline();
    const theirs = note("n1", { title: "Theirs", updatedAt: iso(11) });
    server.queue.push(response({ notes: [theirs] }), response({ notes: [theirs] }));
    await sync.pull();
    await sync.pull();
    expect((await db.notes.get("n1"))?.title).toBe("Mine");
    const versions = await db.noteVersions.toArray();
    expect(versions.map((v) => [v.noteId, v.source, v.note.title])).toEqual([
      ["n1", "server", "Theirs"],
    ]);
    expect(await db.getMeta("conflicts")).toEqual([
      { noteId: "n1", at: expect.any(Number), versionId: versions[0]?.id },
    ]);
  });

  it("an older server row, or the same text, is no conflict", async () => {
    const { server, sync } = await editedOffline();
    server.queue.push(
      response({ notes: [note("n1", { title: "Older", updatedAt: iso(9) })] }),
      response({
        notes: [
          note("n1", { title: "Mine", body: null, backgroundColor: "c", updatedAt: iso(12) }),
        ],
      })
    );
    await sync.pull();
    await sync.pull();
    expect(await db.noteVersions.count()).toBe(0);
    expect(await db.getMeta("conflicts")).toBeUndefined();
  });

  it("the versions survive a wipe, like the outbox", async () => {
    const { server, sync } = await editedOffline();
    server.queue.push(response({ notes: [note("n1", { title: "Theirs", updatedAt: iso(11) })] }));
    await sync.pull();
    await db.wipe();
    expect(await db.noteVersions.count()).toBe(1);
  });
});

describe("the upgrade to version 3", () => {
  it("fills in the search text of notes stored without it, and keeps the outbox", async () => {
    const { default: Dexie } = await import("dexie");
    const name = `v2-${n++}`;
    const v2 = new Dexie(name);
    v2.version(1).stores({
      folders: "id, parentFolderId, updatedAt",
      notes: "id, parentFolderId, updatedAt",
      reminders: "id, noteId, scheduledAt, [noteId+blockId]",
      meta: "key",
    });
    v2.version(2).stores({
      outbox: "++seq, status, [status+seq], entityId",
      outboxQuarantine: "++seq, userId",
    });
    await v2.table("notes").bulkPut([
      { id: "old", title: "Crème brûlée", body: null, parentFolderId: null },
      { id: "kept", title: "x", body: null, parentFolderId: null, searchText: "already" },
    ]);
    await v2.table("outbox").add({ opId: "o", entityId: "old", status: "pending" });
    v2.close();

    const upgraded = new NoterLocalDb(name);
    expect((await upgraded.notes.get("old"))?.searchText).toBe("creme brulee");
    expect((await upgraded.notes.get("kept"))?.searchText).toBe("already");
    expect(await upgraded.outbox.count()).toBe(1);
    expect(await upgraded.noteVersions.count()).toBe(0);
    await upgraded.delete();
  });
});

describe("the upgrade to version 4", () => {
  it("drops the cursor once, so the next pull is a full one, and keeps the rest", async () => {
    const { default: Dexie } = await import("dexie");
    const name = `v3-${n++}`;
    const v3 = new Dexie(name);
    v3.version(1).stores({
      folders: "id, parentFolderId, updatedAt",
      notes: "id, parentFolderId, updatedAt",
      reminders: "id, noteId, scheduledAt, [noteId+blockId]",
      meta: "key",
    });
    v3.version(2).stores({
      outbox: "++seq, status, [status+seq], entityId",
      outboxQuarantine: "++seq, userId",
    });
    v3.version(3).stores({ noteVersions: "++id, noteId, savedAt" });
    await v3.table("meta").bulkPut([
      { key: "syncCursor", value: iso(24) },
      { key: "userId", value: "me" },
    ]);
    await v3.table("outbox").add({ opId: "o", entityId: "n1", status: "pending" });
    v3.close();

    const server = fakeServer();
    server.queue.push(response({}));
    const upgraded = new NoterLocalDb(name);
    await createSync(upgraded, server.fetcher).pull();
    expect(server.queries[0]?.get("since")).toBeNull();
    expect(await upgraded.getMeta("userId")).toBe("me");
    expect(await upgraded.outbox.count()).toBe(1);
    await upgraded.delete();
  });
});
