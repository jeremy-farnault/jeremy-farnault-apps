import { describe, expect, it } from "vitest";
import { byName, colouredByName } from "./order";

const at = (day: number) => new Date(2026, 0, day);

describe("byName", () => {
  it("sorts A to Z ignoring case and accents, numbers in order", () => {
    const names = ["nordnet", "Épargne", "Avanza", "epargne 10", "epargne 2"];
    expect(
      names
        .map((name) => ({ name }))
        .sort(byName)
        .map((n) => n.name)
    ).toEqual(["Avanza", "Épargne", "epargne 2", "epargne 10", "nordnet"]);
  });
});

describe("colouredByName", () => {
  it("keeps each item's creation-order colour once sorted by name", () => {
    const items = [
      { id: "z", name: "Zebra", color: null, createdAt: at(1) },
      { id: "a", name: "Apple", color: null, createdAt: at(3) },
      { id: "m", name: "Mango", color: "pink", createdAt: at(2) },
    ];
    expect(colouredByName(items, ["red", "green", "blue"], "grey")).toEqual([
      { id: "a", name: "Apple", color: "blue" },
      { id: "m", name: "Mango", color: "pink" },
      { id: "z", name: "Zebra", color: "red" },
    ]);
  });

  it("wraps around the palette", () => {
    const items = [1, 2, 3].map((day) => ({
      name: `n${day}`,
      color: null as string | null,
      createdAt: at(day),
    }));
    expect(colouredByName(items, ["red", "green"], "grey").map((i) => i.color)).toEqual([
      "red",
      "green",
      "red",
    ]);
  });
});
