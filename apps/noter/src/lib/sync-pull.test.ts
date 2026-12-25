// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import * as schema from "@jf/db";
import { folders, notes, reminders } from "@jf/db";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { PULL_OVERLAP_MS, manifestHash, parsePullParams, pullChanges } from "./sync-pull";

const MIGRATIONS = resolve(__dirname, "../../../../packages/db/drizzle");

/**
 * The shared database's migrations, replayed in PGlite. Two old ones for other apps don't
 * replay from scratch (0016, 0051); Noter's tables do, which is all these tests need.
 */
async function testDb() {
  const client = new PGlite();
  for (const file of readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    const sqlText = readFileSync(resolve(MIGRATIONS, file), "utf8");
    await client.exec(sqlText.replace(/--> statement-breakpoint/g, "")).catch(() => {});
  }
  // No user rows: the foreign keys to "user" are switched off.
  await client.exec("SET session_replication_role = replica");
  return drizzle(client, { schema });
}

const T0 = new Date("2026-12-24T10:00:00.000Z");
const later = (ms: number) => new Date(T0.getTime() + ms);
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

let db: Awaited<ReturnType<typeof testDb>>;

beforeAll(async () => {
  db = await testDb();
  await db.insert(folders).values([
    { id: id(1), userId: "me", name: "Work", createdAt: T0, updatedAt: T0 },
    { id: id(2), userId: "me", name: "Old", archivedAt: T0, createdAt: T0, updatedAt: T0 },
    { id: id(3), userId: "other", name: "Theirs", createdAt: T0, updatedAt: T0 },
  ]);
  await db.insert(notes).values([
    {
      id: id(11),
      userId: "me",
      parentFolderId: id(1),
      title: "Plan",
      createdAt: T0,
      updatedAt: T0,
    },
    { id: id(12), userId: "me", title: "Later", createdAt: T0, updatedAt: later(60_000) },
    { id: id(13), userId: "other", title: "Secret", createdAt: T0, updatedAt: T0 },
  ]);
  await db.insert(reminders).values([
    {
      id: id(21),
      userId: "me",
      noteId: id(11),
      blockId: "b1",
      title: "Call",
      scheduledAt: T0,
      createdAt: T0,
      updatedAt: T0,
    },
  ]);
}, 60_000);

describe("pullChanges", () => {
  it("hydrates everything of the user's, archived rows included, with the ids", async () => {
    const res = await pullChanges(db, "me", { since: null, manifestHash: null }, later(120_000));
    expect(res.now).toBe(later(120_000).toISOString());
    expect(res.userId).toBe("me");
    expect(res.folders.map((f) => f.name).sort()).toEqual(["Old", "Work"]);
    expect(res.notes.map((n) => n.title).sort()).toEqual(["Later", "Plan"]);
    expect(res.reminders.map((r) => r.title)).toEqual(["Call"]);
    expect(res.manifest.ids).toEqual({
      folders: [id(1), id(2)],
      notes: [id(11), id(12)],
      reminders: [id(21)],
    });
    expect(res.manifest.hash).toBe(
      manifestHash(res.manifest.ids ?? { folders: [], notes: [], reminders: [] })
    );
  });

  it("sends dates as ISO strings and never the search columns", async () => {
    const res = await pullChanges(db, "me", { since: null, manifestHash: null });
    const note = res.notes.find((n) => n.id === id(11));
    expect(note?.updatedAt).toBe(T0.toISOString());
    expect(note).not.toHaveProperty("searchText");
    expect(note).not.toHaveProperty("searchVector");
  });

  it("sends only what changed since, minus the overlap", async () => {
    const res = await pullChanges(db, "me", { since: later(60_000), manifestHash: null });
    expect(res.notes.map((n) => n.id)).toEqual([id(12)]);
    expect(res.folders).toEqual([]);
    const justAfter = await pullChanges(db, "me", {
      since: later(60_000 + PULL_OVERLAP_MS),
      manifestHash: null,
    });
    expect(justAfter.notes.map((n) => n.id)).toEqual([id(12)]);
  });

  it("leaves the ids out when the client's hash matches, and sends them when a row is gone", async () => {
    const full = await pullChanges(db, "me", { since: null, manifestHash: null });
    const same = await pullChanges(db, "me", {
      since: later(120_000),
      manifestHash: full.manifest.hash,
    });
    expect(same.manifest).toEqual({ hash: full.manifest.hash });

    await db.delete(notes).where(eq(notes.id, id(12)));
    const afterDelete = await pullChanges(db, "me", {
      since: later(120_000),
      manifestHash: full.manifest.hash,
    });
    expect(afterDelete.manifest.hash).not.toBe(full.manifest.hash);
    expect(afterDelete.manifest.ids?.notes).toEqual([id(11)]);
  });
});

describe("parsePullParams", () => {
  const parse = (q: string) => parsePullParams(new URL(`http://x/api/sync/pull${q}`));

  it("reads since and the hash", () => {
    expect(parse("?since=2026-12-24T10:00:00.000Z&manifestHash=abc&v=1")).toEqual({
      since: T0,
      manifestHash: "abc",
    });
    expect(parse("?v=1")).toEqual({ since: null, manifestHash: null });
  });

  it("refuses a bad date, and asks another protocol version to upgrade", () => {
    expect(parse("?v=1&since=yesterday")).toEqual({ error: "Invalid since" });
    expect(parse("?v=2")).toEqual({ upgradeRequired: true });
    expect(parse("")).toEqual({ upgradeRequired: true });
  });
});
