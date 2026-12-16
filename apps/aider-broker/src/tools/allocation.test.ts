import type { PortfolioSnapshot } from "@jf/financer-portfolio";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./allocation-query", () => ({
  getPortfolioSnapshot: vi.fn(),
  latestPortfolioMonth: vi.fn(),
}));

import { executeGetAllocation } from "./allocation";
import { getPortfolioSnapshot, latestPortfolioMonth } from "./allocation-query";

const mockedSnapshot = vi.mocked(getPortfolioSnapshot);
const mockedLatest = vi.mocked(latestPortfolioMonth);

const tag = (assetClass: string, region: string) => [
  { dimension: "assetClass" as const, bucket: assetClass, percent: 100 },
  { dimension: "region" as const, bucket: region, percent: 100 },
];

function snapshot(partial: Partial<PortfolioSnapshot> = {}): PortfolioSnapshot {
  return {
    month: "2026-11",
    homeCurrency: "SEK",
    rates: { USD: 1, SEK: 10 },
    homeBiasThreshold: 0.3,
    target: null,
    sources: [
      {
        id: "fund",
        name: "Index fund",
        kind: "asset",
        currency: "SEK",
        investable: true,
        value: 6000,
        flow: null,
        splits: tag("equity", "northAmerica"),
        labels: ["kids"],
      },
      {
        id: "nordic",
        name: "Nordic fund",
        kind: "asset",
        currency: "SEK",
        investable: true,
        value: 3000,
        flow: null,
        splits: tag("equity", "nordics"),
        labels: [],
      },
      {
        id: "house",
        name: "House",
        kind: "asset",
        currency: "SEK",
        investable: false,
        value: 1000,
        flow: null,
        splits: [],
        labels: [],
      },
    ],
    holdings: [],
    ...partial,
  };
}

const parse = async (args: unknown) => JSON.parse(await executeGetAllocation("user-1", args));

describe("executeGetAllocation", () => {
  beforeEach(() => {
    mockedSnapshot.mockReset();
    mockedLatest.mockReset();
  });

  it("reads the latest month with values by default and reports the total picture", async () => {
    mockedLatest.mockResolvedValue("2026-11");
    mockedSnapshot.mockResolvedValue(snapshot());

    const result = await parse({});

    expect(mockedSnapshot).toHaveBeenCalledWith("user-1", "2026-11");
    expect(result).toMatchObject({
      month: "2026-11",
      picture: "total",
      home_currency: "SEK",
      value: 10000,
      by_asset_class: [{ name: "Equity", value: 9000, share_percent: 90 }],
      untagged: { asset_class: 1000, region: 1000 },
      home_bias: {
        nordic_share_of_investable_equity_percent: 33.3,
        threshold_percent: 30,
        over_threshold: true,
      },
      by_label: [{ name: "kids", value: 6000, share_percent: 60 }],
    });
    expect(result.target_vs_investable).toBeUndefined();
  });

  it("takes the investable picture and a given month, with the target gaps", async () => {
    mockedSnapshot.mockResolvedValue(
      snapshot({ target: { profile: "balanced", percents: { equity: 60, bonds: 40 } } })
    );

    const result = await parse({ picture: "investable", month: "2026-10" });

    expect(mockedLatest).not.toHaveBeenCalled();
    expect(mockedSnapshot).toHaveBeenCalledWith("user-1", "2026-10");
    expect(result.value).toBe(9000);
    expect(result.untagged).toEqual({ asset_class: 0, region: 0 });
    expect(result.target_vs_investable).toEqual([
      {
        asset_class: "Equity",
        target_percent: 60,
        actual_percent: 100,
        state: "over",
        gap_amount: -3600,
      },
      {
        asset_class: "Bonds",
        target_percent: 40,
        actual_percent: 0,
        state: "under",
        gap_amount: 3600,
      },
    ]);
  });

  it("ignores a malformed month and an unknown picture", async () => {
    mockedLatest.mockResolvedValue("2026-11");
    mockedSnapshot.mockResolvedValue(snapshot());

    const result = await parse({ picture: "everything", month: "November" });

    expect(mockedSnapshot).toHaveBeenCalledWith("user-1", "2026-11");
    expect(result.picture).toBe("total");
  });

  it("says when there are no values at all", async () => {
    mockedLatest.mockResolvedValue(null);
    expect(await parse({})).toEqual({ error: "no_portfolio_values" });
  });

  it("reports a lookup failure without throwing", async () => {
    mockedLatest.mockRejectedValue(new Error("db down"));
    expect(await parse({})).toEqual({ error: "lookup_failed" });
  });
});
