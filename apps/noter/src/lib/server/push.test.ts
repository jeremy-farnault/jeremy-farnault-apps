// @vitest-environment node
import { notes } from "@jf/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { id, testDb } from "../../test/pglite";
import type { Envelope, Op } from "../sync-protocol";
import { OpError } from "./mutations";
import { MAX_OPS_PER_PUSH, isPermanent, parsePushBody, pushOps } from "./push";

// A switch to make the database "unreachable" for one op: a retryable failure.
const outage = vi.hoisted(() => ({ onTitle: null as string | null }));
vi.mock("./mutations", async (importOriginal) => {
  const real = await importOriginal<typeof import("./mutations")>();
  return {
    ...real,
    applyOp: (userId: string, op: Op, t: unknown) => {
      if (outage.onTitle && "title" in op && op.title === outage.onTitle) {
        return Promise.reject(new Error("connection terminated"));
      }
      return real.applyOp(userId, op, t as never);
    },
  };
});

let db: Awaited<ReturnType<typeof testDb>>;
beforeEach(async () => {
  db = await testDb();
  outage.onTitle = null;
}, 60_000);

let n = 0;
const envelope = (op: Op, opId = `op-${++n}`): Envelope => ({
  opId,
  clientAt: "2026-12-25T10:00:00.000Z",
  op,
});
const createNote = (k: number, title = `Note ${k}`, parentFolderId: string | null = null): Op => ({
  type: "note.create",
  id: id(k),
  parentFolderId,
  title,
  body: null,
  backgroundColor: "var(--surface-100)",
});

describe("pushOps", () => {
  it("applies the ops in order, each with the rows it wrote, dates as text", async () => {
    const results = await pushOps(
      "me",
      [
        envelope({
          type: "folder.create",
          id: id(1),
          parentFolderId: null,
          name: "Work",
          color: null,
        }),
        envelope(createNote(10, "Inside", id(1))),
        envelope({ type: "note.setPinned", id: id(10), pinned: true }),
      ],
      db
    );
    expect(results.map((r) => r.status)).toEqual(["ok", "ok", "ok"]);
    const last = results[2];
    expect(last?.status === "ok" && last.rows.notes?.[0]).toMatchObject({
      id: id(10),
      pinned: true,
      parentFolderId: id(1),
    });
    expect(last?.status === "ok" && typeof last.rows.notes?.[0]?.updatedAt).toBe("string");
  });

  it("a permanent failure doesn't stop the ops after it", async () => {
    const results = await pushOps(
      "me",
      [
        envelope({ type: "note.setPinned", id: id(99), pinned: true }),
        { opId: "garbage", op: { type: "note.explode" } },
        envelope(createNote(10)),
      ],
      db
    );
    expect(results[0]).toMatchObject({
      status: "failed",
      permanent: true,
      error: "Note not found",
      gone: true,
    });
    expect(results[1]).toMatchObject({ opId: "garbage", status: "failed", permanent: true });
    expect(results[2]?.status).toBe("ok");
  });

  it("stops at the first retryable failure and skips the rest, in order", async () => {
    outage.onTitle = "Boom";
    const results = await pushOps(
      "me",
      [envelope(createNote(10)), envelope(createNote(11, "Boom")), envelope(createNote(12))],
      db
    );
    expect(results.map((r) => r.status)).toEqual(["ok", "failed", "skipped"]);
    expect(results[1]).toMatchObject({ permanent: false });
    expect((await db.select().from(notes)).map((r) => r.id)).toEqual([id(10)]);
  });

  it("an opId sent twice, or a create already applied, is a success", async () => {
    const op = envelope(createNote(10), "same");
    const results = await pushOps("me", [op, op], db);
    expect(results.map((r) => r.status)).toEqual(["ok", "ok"]);
    expect(results[1]).toEqual(results[0]);
    const later = await pushOps("me", [envelope(createNote(10), "same")], db);
    expect(later[0]?.status).toBe("ok");
    expect(await db.select().from(notes)).toHaveLength(1);
  });
});

describe("parsePushBody", () => {
  it("takes v 1 and an array of ops", () => {
    expect(parsePushBody({ v: 1, userId: "me", ops: [] })).toEqual({ userId: "me", ops: [] });
  });

  it("asks another version to upgrade, and refuses bad or oversized bodies", () => {
    expect(parsePushBody({ v: 2, ops: [] })).toEqual({ upgradeRequired: true });
    expect(parsePushBody({ ops: [] })).toEqual({ upgradeRequired: true });
    expect(parsePushBody(null)).toEqual({ error: "Invalid body" });
    expect(parsePushBody({ v: 1, ops: [] })).toEqual({ error: "Invalid userId" });
    expect(parsePushBody({ v: 1, userId: "me", ops: {} })).toEqual({ error: "Invalid ops" });
    const tooMany = Array(MAX_OPS_PER_PUSH + 1).fill({});
    expect(parsePushBody({ v: 1, userId: "me", ops: tooMany })).toHaveProperty("error");
  });
});

describe("isPermanent", () => {
  it("keeps retrying lost connections, never data the database refuses", () => {
    expect(isPermanent(new OpError("Note not found"))).toBe(true);
    expect(isPermanent(new OpError("busy", false))).toBe(false);
    expect(isPermanent(Object.assign(new Error("fk"), { code: "23503" }))).toBe(true);
    expect(isPermanent(Object.assign(new Error("wrapped"), { cause: { code: "22P02" } }))).toBe(
      true
    );
    expect(isPermanent(Object.assign(new Error("gone"), { code: "57P01" }))).toBe(false);
    expect(isPermanent(new Error("connection terminated"))).toBe(false);
  });
});
