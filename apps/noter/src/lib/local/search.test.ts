import { describe, expect, it } from "vitest";
import { noteSearchText } from "../search-text";
import type { LocalNote } from "./db";
import { localSearchNotes } from "./search";

let day = 0;
function note(title: string | null, body: string | null, over: Partial<LocalNote> = {}): LocalNote {
  day++;
  return {
    id: `n${day}`,
    userId: "me",
    parentFolderId: null,
    title,
    body,
    backgroundColor: null,
    archivedAt: null,
    pinned: false,
    createdAt: new Date(Date.UTC(2026, 11, 1)),
    updatedAt: new Date(Date.UTC(2026, 11, day)),
    searchText: noteSearchText(title, body),
    ...over,
  };
}

const titles = (notes: LocalNote[]) => notes.map((n) => n.title);

describe("localSearchNotes", () => {
  it("matches words by their start", () => {
    const notes = [note("Groceries", null), note("Programming", null)];
    expect(titles(localSearchNotes(notes, "gro"))).toEqual(["Groceries"]);
    expect(localSearchNotes(notes, "ram")).toEqual([]);
  });

  it("needs every word of the query", () => {
    const notes = [note("Trip", "Book the train to Paris"), note("Trip", "Book a hotel")];
    expect(localSearchNotes(notes, "book par").map((n) => n.body)).toEqual([
      "Book the train to Paris",
    ]);
  });

  it("ignores accents and case, both ways", () => {
    const notes = [note("Crème brûlée", null), note("Cafe", null)];
    expect(titles(localSearchNotes(notes, "CREME bru"))).toEqual(["Crème brûlée"]);
    expect(titles(localSearchNotes(notes, "café"))).toEqual(["Cafe"]);
  });

  it("leaves archived notes out", () => {
    const notes = [note("Old plan", null, { archivedAt: new Date() }), note("Plan", null)];
    expect(titles(localSearchNotes(notes, "plan"))).toEqual(["Plan"]);
  });

  it("ranks the title's start, then the title, then the body, then the newest", () => {
    const notes = [
      note("Notes", "garden ideas"),
      note("My garden", null),
      note("Garden tools", null),
      note("Shopping", "garden hose"),
      note("Gardening", null),
    ];
    expect(titles(localSearchNotes(notes, "garden"))).toEqual([
      "Gardening",
      "Garden tools",
      "My garden",
      "Shopping",
      "Notes",
    ]);
  });

  it("returns nothing for an empty query, and at most 50", () => {
    const many = Array.from({ length: 60 }, () => note("Same", null));
    expect(localSearchNotes(many, "  ")).toEqual([]);
    expect(localSearchNotes(many, "same")).toHaveLength(50);
  });
});
