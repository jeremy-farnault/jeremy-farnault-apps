import { describe, expect, it } from "vitest";
import { INITIAL_RATING, rate, rateVote } from "./glicko2";

describe("Glicko-2", () => {
  it("matches the worked example in Glickman's paper", () => {
    const player = { rating: 1500, deviation: 200, volatility: 0.06 };
    const result = rate(player, [
      { opponent: { rating: 1400, deviation: 30, volatility: 0.06 }, score: 1 },
      { opponent: { rating: 1550, deviation: 100, volatility: 0.06 }, score: 0 },
      { opponent: { rating: 1700, deviation: 300, volatility: 0.06 }, score: 0 },
    ]);

    expect(result.rating).toBeCloseTo(1464.06, 1);
    expect(result.deviation).toBeCloseTo(151.52, 1);
    expect(result.volatility).toBeCloseTo(0.05999, 4);
  });

  it("raises the winner and lowers the loser by the same amount from equal ratings", () => {
    const { winner, loser } = rateVote(INITIAL_RATING, INITIAL_RATING);

    expect(winner.rating).toBeGreaterThan(1500);
    expect(loser.rating).toBeLessThan(1500);
    expect(winner.rating - 1500).toBeCloseTo(1500 - loser.rating, 6);
    expect(winner.deviation).toBeLessThan(350);
  });

  it("moves ratings less for a down-weighted vote, and not at all for a weightless one", () => {
    const full = rateVote(INITIAL_RATING, INITIAL_RATING);
    const half = rateVote(INITIAL_RATING, INITIAL_RATING, 0.5);
    const none = rateVote(INITIAL_RATING, INITIAL_RATING, 0);

    expect(half.winner.rating - 1500).toBeGreaterThan(0);
    expect(half.winner.rating).toBeLessThan(full.winner.rating);
    expect(none.winner).toEqual(INITIAL_RATING);
  });

  it("grows the deviation of a player who didn't play", () => {
    const rested = rate({ rating: 1600, deviation: 50, volatility: 0.06 }, []);

    expect(rested.rating).toBe(1600);
    expect(rested.deviation).toBeGreaterThan(50);
  });
});
