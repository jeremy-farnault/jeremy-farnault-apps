import { describe, expect, it } from "vitest";
import { pickSetAside, planRebase } from "./rebase";

const at = (day: number) => new Date(Date.UTC(2026, 11, day));

describe("planRebase", () => {
  it("moves values onto the destination slot with the same label, ignoring case and spaces", () => {
    const plan = planRebase(
      [{ valueId: "v1", label: " Partner ", value: "Sam" }],
      [],
      [{ id: "s1", label: "partner" }]
    );
    expect(plan.repoint).toEqual([{ valueId: "v1", slotId: "s1" }]);
    expect(plan.setAside).toEqual([]);
  });

  it("sets aside a value with no matching slot instead of deleting it", () => {
    const plan = planRebase(
      [{ valueId: "v1", label: "Kids", value: "Two" }],
      [],
      [{ id: "s1", label: "Partner" }]
    );
    expect(plan.setAside).toEqual(["v1"]);
    expect(plan.drop).toEqual([]);
  });

  it("sets aside the second of two values that land on the same slot", () => {
    const plan = planRebase(
      [
        { valueId: "v1", label: "Kids", value: "Two" },
        { valueId: "v2", label: "kids", value: "Twins" },
      ],
      [],
      [{ id: "s1", label: "Kids" }]
    );
    expect(plan.repoint).toEqual([{ valueId: "v1", slotId: "s1" }]);
    expect(plan.setAside).toEqual(["v2"]);
  });

  it("drops empty values: there is nothing to keep", () => {
    const plan = planRebase([{ valueId: "v1", label: "Kids", value: "  " }], [], []);
    expect(plan.drop).toEqual(["v1"]);
    expect(plan.setAside).toEqual([]);
  });

  it("restores a set-aside value into a free slot with its label", () => {
    const plan = planRebase(
      [],
      [{ id: "a1", label: "Kids", createdAt: at(1) }],
      [{ id: "s1", label: "kids" }]
    );
    expect(plan.restore).toEqual([{ setAsideId: "a1", slotId: "s1" }]);
  });

  it("keeps the current value over a set-aside one for the same slot", () => {
    const plan = planRebase(
      [{ valueId: "v1", label: "Kids", value: "Two" }],
      [{ id: "a1", label: "Kids", createdAt: at(1) }],
      [{ id: "s1", label: "Kids" }]
    );
    expect(plan.repoint).toEqual([{ valueId: "v1", slotId: "s1" }]);
    expect(plan.restore).toEqual([]);
  });

  it("restores the newest of two set-aside values with the same label", () => {
    const plan = planRebase(
      [],
      [
        { id: "old", label: "Kids", createdAt: at(1) },
        { id: "new", label: "Kids", createdAt: at(5) },
      ],
      [{ id: "s1", label: "Kids" }]
    );
    expect(plan.restore).toEqual([{ setAsideId: "new", slotId: "s1" }]);
  });
});

describe("pickSetAside", () => {
  it("skips values already taken", () => {
    const values = [
      { id: "a1", label: "Kids", createdAt: at(5) },
      { id: "a2", label: "kids", createdAt: at(1) },
    ];
    expect(pickSetAside(values, "KIDS", new Set(["a1"]))?.id).toBe("a2");
    expect(pickSetAside(values, "Partner")).toBeUndefined();
  });
});
