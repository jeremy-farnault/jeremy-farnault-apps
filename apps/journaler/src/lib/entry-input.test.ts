import { describe, expect, it } from "vitest";
import { entryProblem } from "./entry-input";

const valid = {
  title: "Dune",
  category: "Book" as const,
  date: "2026-12-14",
  comment: null,
  rating: 8,
};

describe("entryProblem", () => {
  it("accepts a valid entry, with or without a rating", () => {
    expect(entryProblem(valid)).toBeNull();
    expect(entryProblem({ ...valid, rating: null })).toBeNull();
  });

  it("refuses a rating the database rejects", () => {
    expect(entryProblem({ ...valid, rating: 0 })).toBe("Rating goes from 1 to 10");
    expect(entryProblem({ ...valid, rating: 11 })).toBe("Rating goes from 1 to 10");
  });

  it("names a missing title, category or date", () => {
    expect(entryProblem({ ...valid, title: " " })).toBe("Title is required");
    expect(entryProblem({ ...valid, category: "Podcast" as never })).toBe("Choose a category");
    expect(entryProblem({ ...valid, date: "" })).toBe("Choose a date");
  });
});
