import { describe, expect, it } from "vitest";
import { addItem, removeItem } from "./inventory";

describe("inventory", () => {
  it("adds a new item, then stacks it", () => {
    const one = addItem([], "onigiri");
    expect(one).toEqual([{ itemId: "onigiri", quantity: 1 }]);
    expect(addItem(one, "onigiri")).toEqual([{ itemId: "onigiri", quantity: 2 }]);
  });

  it("removes one of a stack, and the entry with the last one", () => {
    const two = [{ itemId: "tea", quantity: 2 }];
    expect(removeItem(two, "tea")).toEqual([{ itemId: "tea", quantity: 1 }]);
    expect(removeItem([{ itemId: "tea", quantity: 1 }], "tea")).toEqual([]);
    expect(removeItem(two, "missing")).toEqual(two);
  });
});
