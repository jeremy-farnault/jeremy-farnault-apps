// @vitest-environment node
import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { id } from "../../test/pglite";
import { NoterLocalDb } from "./db";
import { type Mutations, createMutations } from "./mutations";
import { isReminderSettledLocally } from "./push-guard";

let db: NoterLocalDb;
let m: Mutations;
let name: string;
let k = 0;
const note = { title: "N", body: null, backgroundColor: "var(--surface-100)" };
beforeEach(async () => {
  name = `push-guard-${k++}`;
  db = new NoterLocalDb(name);
  await db.setMeta("userId", "me");
  m = createMutations(db);
  await m.createFolder({ parentFolderId: null, name: "F" }, id(1));
  await m.createNote({ ...note, parentFolderId: id(1) }, id(10));
  await m.createReminder(
    {
      noteId: id(10),
      blockId: "b",
      title: "Call",
      scheduledAt: new Date("2026-12-27T09:00:00Z"),
      repeatRule: "NONE",
    },
    id(20)
  );
  // As if those had reached the server: only what follows is waiting.
  await db.outbox.clear();
});
afterEach(async () => {
  db.close();
  await Dexie.delete(name);
});

const settled = () => isReminderSettledLocally(db, id(20), id(10));

describe("isReminderSettledLocally", () => {
  it("notifies when nothing about it is waiting, or when in doubt", async () => {
    expect(await settled()).toBe(false);
    expect(await isReminderSettledLocally(db, undefined, id(10))).toBe(false);
    await m.updateReminder(id(20), { title: "Renamed" });
    expect(await settled()).toBe(false);
  });

  it("a reminder unknown here notifies: it may come from another device", async () => {
    expect(await isReminderSettledLocally(db, id(99), id(98))).toBe(false);
  });

  it("stays silent for a reminder deleted or done offline", async () => {
    await m.updateReminder(id(20), { isDone: true });
    expect(await settled()).toBe(true);
    await db.outbox.clear();
    await m.deleteReminder(id(20));
    expect(await settled()).toBe(true);
  });

  it("stays silent when its note or folder was deleted or archived offline", async () => {
    await m.archiveNote(id(10));
    expect(await settled()).toBe(true);
    await db.outbox.clear();
    await m.restoreNote(id(10));
    await db.outbox.clear();
    await m.archiveFolder(id(1));
    expect(await settled()).toBe(true);
    await db.outbox.clear();
    await m.restoreFolder(id(1));
    await db.outbox.clear();
    await m.deleteFolder(id(1));
    expect(await settled()).toBe(true);
  });
});
