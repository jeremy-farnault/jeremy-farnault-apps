import { describe, expect, it } from "vitest";
import { computeFolderEffectiveDates, getDescendantIds } from "./folder-utils";

const at = (day: number) => new Date(Date.UTC(2026, 0, day));

const folder = (id: string, parentFolderId: string | null, createdDay = 1) => ({
  id,
  parentFolderId,
  createdAt: at(createdDay),
  updatedAt: at(createdDay),
});

describe("getDescendantIds", () => {
  const tree = [folder("a", null), folder("b", "a"), folder("c", "b"), folder("d", "a")];

  it("returns the folder itself and every level below it", () => {
    expect(getDescendantIds("a", tree).sort()).toEqual(["a", "b", "c", "d"]);
    expect(getDescendantIds("b", tree).sort()).toEqual(["b", "c"]);
  });

  it("returns only the folder when it has no children", () => {
    expect(getDescendantIds("d", tree)).toEqual(["d"]);
  });

  it("ignores a folder whose parent isn't in the list", () => {
    const withOrphan = [...tree, folder("orphan", "missing")];
    expect(getDescendantIds("a", withOrphan)).not.toContain("orphan");
    expect(getDescendantIds("orphan", withOrphan)).toEqual(["orphan"]);
  });
});

describe("computeFolderEffectiveDates", () => {
  const tree = [folder("a", null, 1), folder("b", "a", 2), folder("empty", null, 3)];

  it("falls back to the creation date of a folder with no notes", () => {
    const dates = computeFolderEffectiveDates(tree, []);
    expect(dates.empty).toBe(at(3).getTime());
    expect(dates.a).toBe(at(1).getTime());
  });

  it("rolls up the newest note from a nested folder", () => {
    const notes = [
      { parentFolderId: "b", updatedAt: at(20) },
      { parentFolderId: "a", updatedAt: at(10) },
      { parentFolderId: null, updatedAt: at(30) },
    ];
    const dates = computeFolderEffectiveDates(tree, notes);
    expect(dates.a).toBe(at(20).getTime());
    expect(dates.b).toBe(at(20).getTime());
    expect(dates.empty).toBe(at(3).getTime());
  });

  it("never goes earlier than the folder's creation date", () => {
    const dates = computeFolderEffectiveDates(tree, [{ parentFolderId: "b", updatedAt: at(1) }]);
    expect(dates.b).toBe(at(2).getTime());
  });
});
