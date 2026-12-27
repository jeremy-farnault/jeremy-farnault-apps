import type { Matchup } from "@/service";
import { describe, expect, it } from "vitest";
import { MIN_VOTES_FOR_SHARE, verdictMessage } from "./verdict";

const pair = (left: number, right: number) =>
  ({
    poolSlug: "mixed",
    left: { personId: "a", name: "Ana", deceased: false, photo: { id: "1", url: "", credit: "" } },
    right: {
      personId: "b",
      name: "Brad",
      deceased: false,
      photo: { id: "2", url: "", credit: "" },
    },
    verdict: { left, right },
  }) as Matchup;

describe("verdictMessage", () => {
  it("gives the share who picked the same person, counting this vote", () => {
    // 6 of 9 earlier picked Ana; with this vote, 7 of 10.
    expect(verdictMessage(pair(6, 3), "left")).toBe("70% picked Ana");
    expect(verdictMessage(pair(6, 3), "right")).toBe("40% picked Brad");
  });

  it("says the voter is one of the first below the threshold", () => {
    expect(verdictMessage(pair(MIN_VOTES_FOR_SHARE - 1, 0), "left")).toBe(
      "You're one of the first to judge this pair"
    );
    expect(verdictMessage(pair(0, 0), "right")).toBe("You're one of the first to judge this pair");
  });
});
