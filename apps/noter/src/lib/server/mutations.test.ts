// @vitest-environment node
import { folders, notes, reminders } from "@jf/db";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { id, testDb } from "../../test/pglite";
import type { Op } from "../sync-protocol";
import { OpError, applyOp } from "./mutations";

let db: Awaited<ReturnType<typeof testDb>>;
const apply = (op: Op, userId = "me") => applyOp(userId, op, db);

async function rejects(promise: Promise<unknown>, message: RegExp) {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(OpError);
  expect((error as OpError).permanent).toBe(true);
  expect((error as OpError).message).toMatch(message);
}

const folder = (n: number, parentFolderId: string | null = null): Op => ({
  type: "folder.create",
  id: id(n),
  parentFolderId,
  name: `Folder ${n}`,
  color: null,
});
const note = (n: number, parentFolderId: string | null = null): Op => ({
  type: "note.create",
  id: id(n),
  parentFolderId,
  title: `Note ${n}`,
  body: null,
  backgroundColor: "var(--surface-100)",
});

beforeEach(async () => {
  db = await testDb();
}, 60_000);

describe("creates", () => {
  it("insert the device's id once, and a replay returns the same row", async () => {
    const first = await apply(folder(1));
    const again = await apply(folder(1));
    expect(first.folders?.[0]?.id).toBe(id(1));
    expect(again.folders).toEqual(first.folders);
    expect(await db.select().from(folders)).toHaveLength(1);

    const created = await apply(note(10, id(1)));
    expect(created.notes?.[0]).toMatchObject({
      id: id(10),
      parentFolderId: id(1),
      title: "Note 10",
    });
    expect(created.notes?.[0]).not.toHaveProperty("searchText");
    await apply(note(10, id(1)));
    expect(await db.select().from(notes)).toHaveLength(1);
  });

  it("refuse someone else's folder as parent, or an id that is theirs", async () => {
    await apply(folder(1), "other");
    await rejects(apply(note(10, id(1))), /Folder not found/);
    await rejects(apply(folder(2, id(1))), /Folder not found/);
    await rejects(apply(folder(1)), /Folder not found/);
  });

  it("refuse bad input", async () => {
    await rejects(apply({ ...folder(1), id: "not-a-uuid" } as Op), /Invalid id/);
    await rejects(apply({ ...folder(1), name: "  " } as Op), /Name is required/);
  });
});

describe("updates", () => {
  it("write their values with a new updatedAt, and fail on a missing row", async () => {
    const created = await apply(folder(1));
    const before = created.folders?.[0]?.updatedAt.getTime() ?? 0;
    await new Promise((r) => setTimeout(r, 5));
    const renamed = await apply({ type: "folder.rename", id: id(1), name: " Work " });
    expect(renamed.folders?.[0]?.name).toBe("Work");
    expect(renamed.folders?.[0]?.updatedAt.getTime()).toBeGreaterThan(before);
    const coloured = await apply({ type: "folder.setColor", id: id(1), color: "var(--teal-400)" });
    expect(coloured.folders?.[0]?.color).toBe("var(--teal-400)");
    const missing = await apply({ type: "folder.rename", id: id(9), name: "x" }).catch((e) => e);
    expect(missing).toMatchObject({ permanent: true, gone: true });
    // A create refused because the id is someone else's isn't "gone".
    await apply(folder(5), "other");
    expect(await apply(folder(5)).catch((e) => e)).toMatchObject({ gone: false });
  });

  it("pin is absolute: setting it twice leaves it set", async () => {
    await apply(note(10));
    await apply({ type: "note.setPinned", id: id(10), pinned: true });
    const again = await apply({ type: "note.setPinned", id: id(10), pinned: true });
    expect(again.notes?.[0]?.pinned).toBe(true);
  });

  it("note.update rewrites the search text", async () => {
    await apply(note(10));
    await apply({
      type: "note.update",
      id: id(10),
      title: "Crème",
      body: null,
      backgroundColor: "var(--surface-100)",
    });
    const [row] = await db
      .select()
      .from(notes)
      .where(eq(notes.id, id(10)));
    expect(row?.searchText).toBe("creme");
  });

  it("never touch someone else's rows", async () => {
    await apply(note(10));
    await rejects(
      apply({ type: "note.setPinned", id: id(10), pinned: true }, "other"),
      /Note not found/
    );
    await rejects(
      apply({ type: "note.move", id: id(10), parentFolderId: null }, "other"),
      /Note not found/
    );
    const [row] = await db
      .select()
      .from(notes)
      .where(eq(notes.id, id(10)));
    expect(row?.pinned).toBe(false);
  });

  it("moves refuse a folder into its own subtree", async () => {
    await apply(folder(1));
    await apply(folder(2, id(1)));
    await rejects(apply({ type: "folder.move", id: id(1), parentFolderId: id(2) }), /descendants/);
    const moved = await apply({ type: "folder.move", id: id(2), parentFolderId: null });
    expect(moved.folders?.[0]?.parentFolderId).toBeNull();
  });
});

describe("archiving", () => {
  it("a folder takes its live subtree and their notes, and returns every row it touched", async () => {
    await apply(folder(1));
    await apply(folder(2, id(1)));
    await apply(folder(3, id(1)));
    await apply(note(10, id(2)));
    await apply(note(11, id(3)));
    const earlier = "2026-12-01T00:00:00.000Z";
    await apply({ type: "folder.setArchived", id: id(3), archivedAt: earlier });

    const at = "2026-12-25T10:00:00.000Z";
    const archived = await apply({ type: "folder.setArchived", id: id(1), archivedAt: at });
    expect(archived.folders?.map((f) => f.id).sort()).toEqual([id(1), id(2)]);
    expect(archived.notes?.map((n) => n.id)).toEqual([id(10)]);
    const [three] = await db
      .select()
      .from(folders)
      .where(eq(folders.id, id(3)));
    expect(three?.archivedAt?.toISOString()).toBe(earlier);
  });

  it("restoring puts a folder at the root when its parent is archived, and brings its subtree back", async () => {
    await apply(folder(1));
    await apply(folder(2, id(1)));
    await apply(note(10, id(2)));
    const at = "2026-12-25T10:00:00.000Z";
    await apply({ type: "folder.setArchived", id: id(1), archivedAt: at });

    const restored = await apply({ type: "folder.setArchived", id: id(2), archivedAt: null });
    expect(restored.folders?.find((f) => f.id === id(2))).toMatchObject({
      parentFolderId: null,
      archivedAt: null,
    });
    expect(restored.notes?.map((n) => n.id)).toEqual([id(10)]);
  });

  it("a note restored out of an archived folder lands at the root", async () => {
    await apply(folder(1));
    await apply(note(10, id(1)));
    await apply({ type: "folder.setArchived", id: id(1), archivedAt: "2026-12-25T10:00:00.000Z" });
    const restored = await apply({ type: "note.setArchived", id: id(10), archivedAt: null });
    expect(restored.notes?.[0]).toMatchObject({ archivedAt: null, parentFolderId: null });
  });
});

describe("deletes", () => {
  it("a folder reports everything that went with it, and a replay succeeds", async () => {
    await apply(folder(1));
    await apply(folder(2, id(1)));
    await apply(note(10, id(2)));
    await apply({
      type: "reminder.create",
      id: id(20),
      noteId: id(10),
      blockId: "b1",
      title: "Call",
      scheduledAt: "2026-12-26T09:00:00.000Z",
      repeatRule: "NONE",
    });
    const gone = await apply({ type: "folder.delete", id: id(1) });
    expect(gone.deleted?.folders?.sort()).toEqual([id(1), id(2)]);
    expect(gone.deleted?.notes).toEqual([id(10)]);
    expect(gone.deleted?.reminders).toEqual([id(20)]);
    expect(await db.select().from(notes)).toHaveLength(0);
    expect(await apply({ type: "folder.delete", id: id(1) })).toEqual({
      deleted: { folders: [id(1)] },
    });
  });

  it("a note takes its reminders; someone else's note stays", async () => {
    await apply(note(10));
    await apply(note(11), "other");
    await apply({ type: "note.delete", id: id(11) });
    expect(
      await db
        .select()
        .from(notes)
        .where(eq(notes.id, id(11)))
    ).toHaveLength(1);
    expect((await apply({ type: "note.delete", id: id(10) })).deleted?.notes).toEqual([id(10)]);
  });
});

describe("reminders", () => {
  const create = (n: number, blockId = "b1"): Op => ({
    type: "reminder.create",
    id: id(n),
    noteId: id(10),
    blockId,
    title: "Call",
    scheduledAt: "2026-12-26T09:00:00.000Z",
    repeatRule: "WEEKLY",
  });

  it("a replayed create returns the same row; a second one for the block yields to the first", async () => {
    await apply(note(10));
    const first = await apply(create(20));
    expect(await apply(create(20))).toEqual(first);
    const other = await apply(create(21));
    expect(other.reminders?.[0]?.id).toBe(id(20));
    expect(other.deleted).toEqual({ reminders: [id(21)] });
    expect(await db.select().from(reminders)).toHaveLength(1);
  });

  it("updates only the fields given, and a missing one deletes fine", async () => {
    await apply(note(10));
    await apply(create(20));
    const done = await apply({ type: "reminder.update", id: id(20), fields: { isDone: true } });
    expect(done.reminders?.[0]).toMatchObject({
      isDone: true,
      title: "Call",
      repeatRule: "WEEKLY",
    });
    await rejects(
      apply({ type: "reminder.update", id: id(20), fields: { repeatRule: "HOURLY" as never } }),
      /repeat rule/
    );
    await apply({ type: "reminder.delete", id: id(20) });
    expect(await apply({ type: "reminder.delete", id: id(20) })).toEqual({
      deleted: { reminders: [id(20)] },
    });
  });

  it("refuse a note that isn't the user's", async () => {
    await apply(note(10), "other");
    await rejects(apply(create(20)), /Note not found/);
  });
});
