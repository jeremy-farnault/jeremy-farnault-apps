// @vitest-environment node
import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { id } from "../../test/pglite";
import { NoterLocalDb } from "./db";
import { type Mutations, createMutations } from "./mutations";
import { findReminder, openReminders } from "./reminders";

let db: NoterLocalDb;
let m: Mutations;
let name: string;
let k = 0;
beforeEach(async () => {
  name = `reminders-${k++}`;
  db = new NoterLocalDb(name);
  await db.setMeta("userId", "me");
  m = createMutations(db);
  const note = { parentFolderId: null, body: null, backgroundColor: "var(--surface-100)" };
  await m.createNote({ ...note, title: "Groceries" }, id(1));
  await m.createNote({ ...note, title: "Work" }, id(2));
});
afterEach(async () => {
  db.close();
  await Dexie.delete(name);
});

const at = (iso: string) => new Date(iso);
const reminder = (noteId: string, blockId: string, title: string, when: string) => ({
  noteId,
  blockId,
  title,
  scheduledAt: at(when),
  repeatRule: "NONE" as const,
});

describe("findReminder", () => {
  it("finds a block's row by id, else by its note and block, else nothing", async () => {
    await m.createReminder(reminder(id(1), "b1", "Milk", "2026-12-27T09:00:00Z"), id(10));
    expect((await findReminder(db, id(10), id(1), "b1"))?.title).toBe("Milk");
    // A block saved before ids were written at insert: no reminderId yet.
    expect((await findReminder(db, null, id(1), "b1"))?.id).toBe(id(10));
    // The id in the block wins over a stale pair.
    expect((await findReminder(db, id(10), id(2), "other"))?.id).toBe(id(10));
    expect(await findReminder(db, id(99), id(1), "missing")).toBeNull();
    expect(await findReminder(db, null, "", null)).toBeNull();
  });
});

describe("openReminders", () => {
  it("lists reminders not done, soonest first, with their note's title", async () => {
    await m.createReminder(reminder(id(2), "b", "Call Ana", "2026-12-28T09:00:00Z"), id(11));
    await m.createReminder(reminder(id(1), "a", "Milk", "2026-12-27T09:00:00Z"), id(10));
    await m.createReminder(reminder(id(1), "c", "Eggs", "2026-12-26T09:00:00Z"), id(12));
    await m.updateReminder(id(12), { isDone: true });
    const list = await openReminders(db);
    expect(list.map((r) => [r.title, r.noteTitle])).toEqual([
      ["Milk", "Groceries"],
      ["Call Ana", "Work"],
    ]);
  });

  it("drops a reminder whose note is gone, and follows local changes at once", async () => {
    await m.createReminder(reminder(id(2), "b", "Call Ana", "2026-12-28T09:00:00Z"), id(11));
    await m.deleteNote(id(2));
    expect(await openReminders(db)).toEqual([]);
  });
});
