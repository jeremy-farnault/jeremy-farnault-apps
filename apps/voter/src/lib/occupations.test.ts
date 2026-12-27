import { describe, expect, it } from "vitest";
import { splitOccupations } from "./occupations";

describe("splitOccupations", () => {
  it("shows the first three and hides the rest", () => {
    expect(splitOccupations(["actor", "model", "singer", "dancer", "writer"])).toEqual({
      shown: ["actor", "model", "singer"],
      hidden: ["dancer", "writer"],
    });
  });

  it("hides nothing at three or fewer", () => {
    expect(splitOccupations(["actor", "model", "singer"]).hidden).toEqual([]);
    expect(splitOccupations([])).toEqual({ shown: [], hidden: [] });
  });
});
