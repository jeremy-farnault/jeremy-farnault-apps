import { describe, expect, it } from "vitest";
import { type EurostatJson, parseEurostat, parseOecdCsv, quarterMonths } from "./cpi";

describe("parseEurostat", () => {
  // Two areas × three months, as JSON-stat lays them out: geo-major, then time.
  const json: EurostatJson = {
    id: ["freq", "unit", "coicop18", "geo", "time"],
    size: [1, 1, 1, 2, 3],
    value: { "0": 100.5, "1": 101, "3": 99.1, "5": 99.8 },
    dimension: {
      geo: { category: { index: { EA20: 0, SE: 1 } } },
      time: { category: { index: { "2026-08": 0, "2026-09": 1, "2026-10": 2 } } },
    },
  };

  it("reads each area's months under its currency, skipping missing values", () => {
    expect(parseEurostat(json)).toEqual([
      { currency: "EUR", month: "2026-08", value: 100.5 },
      { currency: "EUR", month: "2026-09", value: 101 },
      { currency: "SEK", month: "2026-08", value: 99.1 },
      { currency: "SEK", month: "2026-10", value: 99.8 },
    ]);
  });
});

describe("quarterMonths", () => {
  it("gives a quarter's three months", () => {
    expect(quarterMonths("2026-Q3")).toEqual(["2026-07", "2026-08", "2026-09"]);
    expect(quarterMonths("2025-Q4")).toEqual(["2025-10", "2025-11", "2025-12"]);
  });
});

describe("parseOecdCsv", () => {
  const csv = [
    "DATAFLOW,REF_AREA,FREQ,METHODOLOGY,MEASURE,UNIT_MEASURE,EXPENDITURE,ADJUSTMENT,TRANSFORMATION,TIME_PERIOD,OBS_VALUE,OBS_STATUS",
    "X,USA,M,N,CPI,IX,_T,N,_Z,2026-09,141.2,A",
    "X,USA,M,N,CPI,IX,_T,N,_Z,2026-10,141.5,A",
    "X,USA,Q,N,CPI,IX,_T,N,_Z,2026-Q3,141.4,A",
    "X,NZL,Q,N,CPI,IX,_T,N,_Z,2026-Q3,139.85,A",
    "X,JPN,M,N,CPI,IX,_T,N,_Z,2026-10,112,A",
  ].join("\n");

  it("uses an area's monthly series when it has one", () => {
    const usd = parseOecdCsv(csv).filter((r) => r.currency === "USD");
    expect(usd).toEqual([
      { currency: "USD", month: "2026-09", value: 141.2 },
      { currency: "USD", month: "2026-10", value: 141.5 },
    ]);
  });

  it("carries a quarterly-only value across the quarter's three months", () => {
    const nzd = parseOecdCsv(csv).filter((r) => r.currency === "NZD");
    expect(nzd.map((r) => r.month)).toEqual(["2026-07", "2026-08", "2026-09"]);
    expect(nzd.every((r) => r.value === 139.85)).toBe(true);
  });

  it("ignores areas it doesn't map to a currency", () => {
    expect(parseOecdCsv(csv).some((r) => r.value === 112)).toBe(false);
  });
});
