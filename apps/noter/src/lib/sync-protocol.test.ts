import { describe, expect, it } from "vitest";
import { folderFromDto, noteFromDto, reminderFromDto, toDto } from "./sync-protocol";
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
