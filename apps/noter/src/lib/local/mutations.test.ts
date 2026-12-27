// @vitest-environment node
import "fake-indexeddb/auto";
import { folders as folderTable, notes as noteTable } from "@jf/db";
import Dexie from "dexie";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { id, testDb } from "../../test/pglite";
import { pushOps } from "../server/push";
import { NoterLocalDb } from "./db";
import { createFlusher } from "./flush";
import { type Mutations, createMutations } from "./mutations";

let db: NoterLocalDb;
let m: Mutations;
let name: string;
let k = 0;
beforeEach(async () => {
  name = `mutations-${k++}`;
  db = new NoterLocalDb(name);
  await db.setMeta("userId", "me");
  m = createMutations(db);
});
afterEach(async () => {
  db.close();
  await Dexie.delete(name);
});

const queued = async () => (await db.outbox.orderBy("seq").toArray()).map((i) => i.op.type);
const color = "var(--surface-100)";
const note = (parentFolderId: string | null = null) => ({
  parentFolderId,
  title: "T",
  body: null,
  backgroundColor: color,
});

describe("local mutations", () => {
  it("write the store and queue the op together", async () => {
    const folder = await m.createFolder({ parentFolderId: null, name: " Work " }, id(1));
    await m.createNote(note(folder.id), id(10));
    await m.setNotePinned(id(10), true);
    expect(await db.folders.get(id(1))).toMatchObject({ name: "Work", userId: "me" });
    expect(await db.notes.get(id(10))).toMatchObject({ pinned: true, searchText: "t" });
    expect(await queued()).toEqual(["folder.create", "note.create", "note.setPinned"]);
  });

  it("a refused change writes nothing and queues nothing", async () => {
    await m.createFolder({ parentFolderId: null, name: "A" }, id(1));
    await m.createFolder({ parentFolderId: id(1), name: "B" }, id(2));
    await expect(m.moveFolder(id(1), id(2))).rejects.toThrow(/descendants/);
    await expect(m.createFolder({ parentFolderId: null, name: "  " })).rejects.toThrow();
    await expect(
      m.updateNote(id(99), { title: "x", body: null, backgroundColor: color })
    ).rejects.toThrow();
    expect((await db.folders.get(id(1)))?.parentFolderId).toBeNull();
    expect(await queued()).toEqual(["folder.create", "folder.create"]);
  });

  it("archives a folder with its live subtree and restores all of it", async () => {
    await m.createFolder({ parentFolderId: null, name: "A" }, id(1));
    await m.createFolder({ parentFolderId: id(1), name: "B" }, id(2));
    await m.createNote(note(id(2)), id(10));
    await m.archiveFolder(id(1));
    expect((await db.folders.toArray()).every((f) => f.archivedAt)).toBe(true);
    expect((await db.notes.get(id(10)))?.archivedAt).toBeInstanceOf(Date);
    await m.restoreFolder(id(1));
    expect((await db.folders.toArray()).every((f) => f.archivedAt === null)).toBe(true);
    expect((await db.notes.get(id(10)))?.archivedAt).toBeNull();
  });

  it("restores a note to the root when its folder is archived", async () => {
    await m.createFolder({ parentFolderId: null, name: "A" }, id(1));
    await m.createNote(note(id(1)), id(10));
    await m.archiveNote(id(10));
    await m.archiveFolder(id(1));
    await m.restoreNote(id(10));
    expect(await db.notes.get(id(10))).toMatchObject({ archivedAt: null, parentFolderId: null });
  });

  it("deletes a folder with everything under it", async () => {
    await m.createFolder({ parentFolderId: null, name: "A" }, id(1));
    await m.createFolder({ parentFolderId: id(1), name: "B" }, id(2));
    await m.createNote(note(id(2)), id(10));
    await m.createReminder({
      noteId: id(10),
      blockId: "b",
      title: "Call",
      scheduledAt: new Date("2026-12-27T09:00:00Z"),
      repeatRule: "NONE",
    });
    await m.deleteFolder(id(1));
    expect([await db.folders.count(), await db.notes.count(), await db.reminders.count()]).toEqual([
      0, 0, 0,
    ]);
  });

  it("one reminder per block: the second create returns the first and queues nothing", async () => {
    await m.createNote(note(), id(10));
    const input = {
      noteId: id(10),
      blockId: "b",
      title: "Call",
      scheduledAt: new Date("2026-12-27T09:00:00Z"),
      repeatRule: "NONE" as const,
    };
    const first = await m.createReminder(input, id(20));
    const second = await m.createReminder(input, id(21));
    expect(second.id).toBe(first.id);
    expect(await queued()).toEqual(["note.create", "reminder.create"]);
  });

  it("an offline session converges with the server once sent", async () => {
    const server = await testDb();
    await m.createFolder({ parentFolderId: null, name: "Work" }, id(1));
    await m.createFolder({ parentFolderId: id(1), name: "Sub" }, id(2));
    await m.createNote(note(id(2)), id(10));
    await m.updateNote(id(10), { title: "Edited", body: "text", backgroundColor: color });
    await m.moveNote(id(10), id(1));
    await m.setNotePinned(id(10), true);
    await m.createNote(note(), id(11));
    await m.createFolder({ parentFolderId: null, name: "Old" }, id(3));
    await m.createNote(note(id(3)), id(12));
    await m.archiveFolder(id(3));
    await m.setNoteColor(id(11), "var(--red-100)");

    const flusher = createFlusher(db, {
      post: async ({ userId, ops }) =>
        new Response(JSON.stringify(await pushOps(userId, ops, server))),
    });
    expect(await flusher.flush()).toBe("done");
    expect(await db.outbox.count()).toBe(0);

    const shape = (
      rows: { id: string; parentFolderId: string | null; archivedAt: Date | null }[]
    ) =>
      rows
        .map((r) => [r.id, r.parentFolderId, r.archivedAt === null])
        .sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    expect(shape(await server.select().from(folderTable))).toEqual(
      shape(await db.folders.toArray())
    );
    expect(shape(await server.select().from(noteTable))).toEqual(shape(await db.notes.toArray()));
    const serverNote = (await server.select().from(noteTable)).find((n) => n.id === id(10));
    expect(serverNote).toMatchObject({ title: "Edited", body: "text", pinned: true });
    const colored = (await server.select().from(noteTable)).find((n) => n.id === id(11));
    expect(colored?.backgroundColor).toBe("var(--red-100)");
  }, 60_000);
});
