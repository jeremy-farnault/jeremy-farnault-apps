import { describe, expect, it } from "vitest";
import {
  OP_TYPES,
  type Op,
  folderFromDto,
  noteFromDto,
  reminderFromDto,
  toDto,
} from "./sync-protocol";
import type { Folder, Note, Reminder } from "./types";

const at = (iso: string) => new Date(iso);

describe("sync protocol", () => {
  it("round-trips a note, archived or not", () => {
    const note: Note = {
      id: "n1",
      userId: "u1",
      parentFolderId: null,
      title: "Shopping",
      body: '{"type":"doc"}',
      backgroundColor: null,
      archivedAt: null,
      pinned: true,
      createdAt: at("2026-12-01T08:00:00.000Z"),
      updatedAt: at("2026-12-24T21:30:15.123Z"),
    };
    const dto = toDto(note);
    expect(dto.updatedAt).toBe("2026-12-24T21:30:15.123Z");
    expect(dto.archivedAt).toBeNull();
    expect(noteFromDto(JSON.parse(JSON.stringify(dto)))).toEqual(note);
    const archived = { ...note, archivedAt: at("2026-12-20T10:00:00.000Z") };
    expect(noteFromDto(toDto(archived)).archivedAt).toEqual(archived.archivedAt);
  });

  it("round-trips a folder", () => {
    const folder: Folder = {
      id: "f1",
      userId: "u1",
      parentFolderId: "f0",
      name: "Work",
      color: "var(--teal-400)",
      archivedAt: at("2026-12-20T10:00:00.000Z"),
      createdAt: at("2026-11-01T08:00:00.000Z"),
      updatedAt: at("2026-12-20T10:00:00.000Z"),
    };
    expect(folderFromDto(JSON.parse(JSON.stringify(toDto(folder))))).toEqual(folder);
  });

  it("round-trips a reminder, its schedule and firing included", () => {
    const reminder: Reminder = {
      id: "r1",
      userId: "u1",
      noteId: "n1",
      blockId: "b1",
      title: "Call",
      scheduledAt: at("2026-12-25T09:00:00.000Z"),
      repeatRule: "WEEKLY",
      firedAt: null,
      isDone: false,
      createdAt: at("2026-12-01T08:00:00.000Z"),
      updatedAt: at("2026-12-01T08:00:00.000Z"),
    };
    const back = reminderFromDto(JSON.parse(JSON.stringify(toDto(reminder))));
    expect(back).toEqual(reminder);
    expect(back.scheduledAt).toBeInstanceOf(Date);
  });
});

describe("ops", () => {
  // A switch with a `never` default: adding an op type without handling it fails to compile.
  function describeOp(op: Op): string {
    switch (op.type) {
      case "folder.create":
      case "folder.rename":
      case "folder.setColor":
      case "folder.move":
      case "folder.setArchived":
      case "folder.delete":
        return `folder ${op.id}`;
      case "note.create":
      case "note.update":
      case "note.move":
      case "note.setPinned":
      case "note.setArchived":
      case "note.delete":
        return `note ${op.id}`;
      case "reminder.create":
      case "reminder.update":
      case "reminder.delete":
        return `reminder ${op.id}`;
      default: {
        const unhandled: never = op;
        return unhandled;
      }
    }
  }

  it("lists every op type once, and each is handled", () => {
    expect(new Set(OP_TYPES).size).toBe(OP_TYPES.length);
    expect(OP_TYPES).toHaveLength(15);
    expect(describeOp({ type: "note.setPinned", id: "n1", pinned: true })).toBe("note n1");
  });
});
