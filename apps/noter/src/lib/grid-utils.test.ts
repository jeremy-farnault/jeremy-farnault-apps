import { describe, expect, it } from "vitest";
import { type GridItem, splitItems } from "./grid-utils";
import type { Folder, Note } from "./types";

const at = (day: number) => new Date(Date.UTC(2026, 0, day));

const folder = (id: string, name: string, day: number) =>
  ({ id, name, updatedAt: at(day), createdAt: at(day) }) as Folder;

const note = (id: string, title: string | null, day: number, pinned = false) =>
  ({ id, title, pinned, updatedAt: at(day), createdAt: at(day) }) as Note;

const ids = (items: GridItem[]) => items.map((i) => i.data.id);

const folders = [folder("f-beta", "Beta", 5), folder("f-alpha", "Alpha", 2)];
const notes = [
  note("n-delta", "Delta", 4),
  note("n-untitled", null, 3),
  note("n-charlie", "Charlie", 6),
  note("p-zulu", "Zulu", 1, true),
  note("p-echo", "Echo", 7, true),
];

describe("splitItems", () => {
  it("keeps pinned notes apart from folders and other notes", () => {
    const { pinnedItems, normalItems } = splitItems(folders, notes, "modified-desc");
    expect(ids(pinnedItems).sort()).toEqual(["p-echo", "p-zulu"]);
    expect(normalItems.every((i) => i.kind === "folder" || !i.data.pinned)).toBe(true);
    expect(normalItems).toHaveLength(5);
  });

  it("sorts by last change, newest first", () => {
    const { pinnedItems, normalItems } = splitItems(folders, notes, "modified-desc");
    expect(ids(pinnedItems)).toEqual(["p-echo", "p-zulu"]);
    expect(ids(normalItems)).toEqual(["n-charlie", "f-beta", "n-delta", "n-untitled", "f-alpha"]);
  });

  it("sorts A to Z, an untitled note as Untitled", () => {
    const { pinnedItems, normalItems } = splitItems(folders, notes, "alpha-asc");
    expect(ids(pinnedItems)).toEqual(["p-echo", "p-zulu"]);
    expect(ids(normalItems)).toEqual(["f-alpha", "f-beta", "n-charlie", "n-delta", "n-untitled"]);
  });

  it("sorts Z to A", () => {
    const { pinnedItems, normalItems } = splitItems(folders, notes, "alpha-desc");
    expect(ids(pinnedItems)).toEqual(["p-zulu", "p-echo"]);
    expect(ids(normalItems)).toEqual(["n-untitled", "n-delta", "n-charlie", "f-beta", "f-alpha"]);
  });

  it("sorts by type: folders first, then notes, each A to Z", () => {
    const { normalItems } = splitItems(folders, notes, "type");
    expect(ids(normalItems)).toEqual(["f-alpha", "f-beta", "n-charlie", "n-delta", "n-untitled"]);
  });

  it("dates a folder by its newest note when given, else by its own change", () => {
    const { normalItems } = splitItems(folders, notes, "modified-desc", {
      "f-alpha": at(9).getTime(),
    });
    expect(ids(normalItems)).toEqual(["f-alpha", "n-charlie", "f-beta", "n-delta", "n-untitled"]);
  });
});
