import { describe, expect, it } from "vitest";
import {
  type PerformanceInput,
  buildPerformance,
  dietz,
  holdingSeries,
  pastFlowsTable,
  volatility,
} from "./performance";

// USD-based rates, as the month rates are stored. SEK weakens from 10 to 11 per USD in March.
const monthRates = {
  "2026-01": { USD: 1, SEK: 10, NZD: 2 },
  "2026-02": { USD: 1, SEK: 10, NZD: 2 },
  "2026-03": { USD: 1, SEK: 11, NZD: 2 },
};

type Source = PerformanceInput["sources"][number];

function source(partial: Partial<Source> & Pick<Source, "id">): Source {
  return {
    name: partial.id,
    kind: "asset",
    investable: true,
    currency: "SEK",
    color: null,
    ...partial,
  };
}

/** Values and flows as `{ month: amount }` per source id. */
function input(
  sources: Source[],
  values: Record<string, Record<string, number>>,
  flows: Record<string, Record<string, number>>,
  partial: Partial<PerformanceInput> = {}
): PerformanceInput {
  const rows = <T extends string>(data: Record<string, Record<string, number>>, key: T) =>
    Object.entries(data).flatMap(([sourceId, months]) =>
      Object.entries(months).map(([month, amount]) => ({ sourceId, month, [key]: amount }))
    ) as ({ sourceId: string; month: string } & Record<T, number>)[];
  return {
    sources,
    values: rows(values, "value"),
    flows: rows(flows, "amount"),
    monthRates,
    homeCurrency: "SEK",
    range: "ytd",
    currentMonth: "2026-03",
    month: "2026-03",
    ...partial,
  };
}

function ready(performance: ReturnType<typeof buildPerformance>) {
  if (performance.status !== "ready") throw new Error(`waiting: ${performance.reason}`);
  return performance;
}

const monthOf = (p: ReturnType<typeof ready>, id: string, month: string) =>
  p.sources.find((s) => s.id === id)?.months.find((m) => m.month === month);

describe("dietz", () => {
  it("takes the flow out of the gain and counts half of it as invested", () => {
    // 1000 → 1150 with 100 deposited: 50 of growth on 1000 + 100/2.
    expect(dietz({ start: 1000, end: 1150, flow: 100 })).toBeCloseTo(50 / 1050);
  });

  it("has none when nothing was invested", () => {
    expect(dietz({ start: 0, end: 0, flow: 0 })).toBeNull();
    expect(dietz({ start: 100, end: 0, flow: -300 })).toBeNull();
  });
});

describe("buildPerformance, a source's month", () => {
  it("doesn't count a deposit as growth", () => {
    const p = ready(
      buildPerformance(
        input(
          [source({ id: "nordnet" })],
          { nordnet: { "2026-01": 1000, "2026-02": 1150 } },
          {
            nordnet: { "2026-02": 100 },
          }
        )
      )
    );
    expect(monthOf(p, "nordnet", "2026-02")?.local).toBeCloseTo(50 / 1050);
  });

  it("doesn't count a withdrawal as a loss", () => {
    const p = ready(
      buildPerformance(
        input(
          [source({ id: "nordnet" })],
          { nordnet: { "2026-01": 1000, "2026-02": 900 } },
          {
            nordnet: { "2026-02": -100 },
          }
        )
      )
    );
    expect(monthOf(p, "nordnet", "2026-02")?.local).toBeCloseTo(0);
  });

  it("has no return without a recorded flow, but a return with a recorded 0", () => {
    const p = ready(
      buildPerformance(
        input(
          [source({ id: "a" }), source({ id: "b" })],
          { a: { "2026-01": 1000, "2026-02": 1100 }, b: { "2026-01": 1000, "2026-02": 1100 } },
          { b: { "2026-02": 0 } }
        )
      )
    );
    expect(monthOf(p, "a", "2026-02")).toEqual({ month: "2026-02", local: null, home: null });
    expect(monthOf(p, "b", "2026-02")?.local).toBeCloseTo(0.1);
  });

  it("gives a new account recorded at 0 the month before a return on its first deposit", () => {
    const p = ready(
      buildPerformance(
        input(
          [source({ id: "new" })],
          { new: { "2026-01": 0, "2026-02": 1050 } },
          {
            new: { "2026-02": 1000 },
          }
        )
      )
    );
    expect(monthOf(p, "new", "2026-02")?.local).toBeCloseTo(50 / 500);
  });

  it("has no return in a source's first month, nor after a gap", () => {
    const p = ready(
      buildPerformance(
        input(
          // Nordnet has a return, so the result isn't waiting.
          [source({ id: "kiwisaver" }), source({ id: "nordnet" })],
          {
            kiwisaver: { "2026-01": 1000, "2026-03": 1100 },
            nordnet: { "2026-02": 1000, "2026-03": 1100 },
          },
          { kiwisaver: { "2026-01": 100, "2026-03": 0 }, nordnet: { "2026-03": 0 } }
        )
      )
    );
    expect(monthOf(p, "kiwisaver", "2026-01")?.home).toBeNull();
    expect(monthOf(p, "kiwisaver", "2026-03")?.home).toBeNull();
  });

  it("adds up a source's entries in a month", () => {
    const p = ready(
      buildPerformance({
        ...input([source({ id: "cash" })], {}, { cash: { "2026-02": 0 } }),
        values: [
          { sourceId: "cash", month: "2026-01", value: 600 },
          { sourceId: "cash", month: "2026-01", value: 400 },
          { sourceId: "cash", month: "2026-02", value: "1100" },
        ],
      })
    );
    expect(monthOf(p, "cash", "2026-02")?.local).toBeCloseTo(0.1);
  });
});

describe("buildPerformance, currencies", () => {
  it("converts the start at the month before's rate, and the end and flow at the month's", () => {
    // NZD 1000 → 1000, no flow: flat in NZD. In SEK, 5000 at February's rate → 5500 at March's.
    const p = ready(
      buildPerformance(
        input(
          [source({ id: "sharesies", currency: "NZD" })],
          { sharesies: { "2026-02": 1000, "2026-03": 1000 } },
          { sharesies: { "2026-03": 0 } }
        )
      )
    );
    const march = monthOf(p, "sharesies", "2026-03");
    expect(march?.local).toBeCloseTo(0);
    expect(march?.home).toBeCloseTo(0.1);
  });

  it("converts a flow at its own month's rate", () => {
    // NZD 1000 + 100 deposited → 1100: flat in NZD. In SEK: 5000 → 6050 with 550 in.
    const p = ready(
      buildPerformance(
        input(
          [source({ id: "sharesies", currency: "NZD" })],
          { sharesies: { "2026-02": 1000, "2026-03": 1100 } },
          { sharesies: { "2026-03": 100 } }
        )
      )
    );
    expect(monthOf(p, "sharesies", "2026-03")?.home).toBeCloseTo(500 / 5275);
  });
});

describe("buildPerformance, the range", () => {
  it("chains the months that have a return and counts the ones missing", () => {
    const p = ready(
      buildPerformance(
        input(
          [source({ id: "nordnet" })],
          { nordnet: { "2025-12": 1000, "2026-01": 1100, "2026-02": 1210, "2026-03": 1300 } },
          { nordnet: { "2026-01": 0, "2026-02": 0 } }
        )
      )
    );
    const nordnet = p.sources[0];
    expect(p.months).toEqual(["2026-01", "2026-02", "2026-03"]);
    expect(nordnet?.period.local).toBeCloseTo(0.21);
    expect(nordnet?.period.months).toBe(2);
    // March has a value but no flow.
    expect(nordnet?.period.missing).toBe(1);
  });

  it("doesn't count months without a value as missing", () => {
    const p = ready(
      buildPerformance(
        input(
          [source({ id: "new" })],
          { new: { "2026-02": 1000, "2026-03": 1100 } },
          {
            new: { "2026-03": 0 },
          }
        )
      )
    );
    // January has no value; February is the first month, so it has none either.
    expect(p.sources[0]?.period).toMatchObject({ months: 1, missing: 1 });
  });

  it("shows the viewed month's return, even outside the range", () => {
    const p = ready(
      buildPerformance(
        input(
          [source({ id: "nordnet" })],
          { nordnet: { "2025-11": 1000, "2025-12": 1100, "2026-01": 1100 } },
          { nordnet: { "2025-12": 0, "2026-01": 0 } },
          { month: "2025-12" }
        )
      )
    );
    expect(p.sources[0]?.month.local).toBeCloseTo(0.1);
  });

  it("covers every month from the first value for all time", () => {
    const p = ready(
      buildPerformance(
        input(
          [source({ id: "nordnet" })],
          { nordnet: { "2025-11": 1000, "2025-12": 1100 } },
          {
            nordnet: { "2025-12": 0 },
          },
          { range: "all" }
        )
      )
    );
    expect(p.months[0]).toBe("2025-11");
    expect(p.months.at(-1)).toBe("2026-03");
  });
});

describe("buildPerformance, the portfolio", () => {
  it("sums the sources in the home currency", () => {
    // SEK 1000 → 1100 (+100); NZD 500 → 500, flat in NZD but +500 SEK from the rate.
    const p = ready(
      buildPerformance(
        input(
          [source({ id: "nordnet" }), source({ id: "sharesies", currency: "NZD" })],
          {
            nordnet: { "2026-02": 1000, "2026-03": 1100 },
            sharesies: { "2026-02": 500, "2026-03": 500 },
          },
          { nordnet: { "2026-03": 0 }, sharesies: { "2026-03": 0 } }
        )
      )
    );
    // Start 1000 + 2500 = 3500 SEK; end 1100 + 2750 = 3850.
    expect(p.portfolio.month.home).toBeCloseTo(350 / 3500);
    expect(p.portfolio.month.local).toBeNull();
  });

  it("has no month when one source with a value lacks a return", () => {
    const p = ready(
      buildPerformance(
        input(
          [source({ id: "nordnet" }), source({ id: "kiwisaver" })],
          {
            nordnet: { "2026-02": 1000, "2026-03": 1100 },
            kiwisaver: { "2026-02": 1000, "2026-03": 1100 },
          },
          { nordnet: { "2026-03": 0 } }
        )
      )
    );
    expect(p.portfolio.month.home).toBeNull();
    // February is the first month (no start), March lacks KiwiSaver's flow.
    expect(p.portfolio.period).toMatchObject({ home: null, months: 0, missing: 2 });
  });

  it("leaves out debts and non-investable sources", () => {
    const p = ready(
      buildPerformance(
        input(
          [
            source({ id: "nordnet" }),
            source({ id: "house", investable: false }),
            source({ id: "loan", kind: "debt" }),
          ],
          {
            nordnet: { "2026-02": 1000, "2026-03": 1100 },
            house: { "2026-02": 100000, "2026-03": 200000 },
            loan: { "2026-02": -5000, "2026-03": -4000 },
          },
          { nordnet: { "2026-03": 0 } }
        )
      )
    );
    expect(p.sources.map((s) => s.id)).toEqual(["nordnet"]);
    expect(p.portfolio.month.home).toBeCloseTo(0.1);
  });
});

describe("buildPerformance, waiting", () => {
  it("waits without an investable source", () => {
    expect(
      buildPerformance(input([source({ id: "house", investable: false })], {}, {})).status
    ).toBe("waiting");
  });

  it("waits until some month has a return", () => {
    expect(
      buildPerformance(
        input([source({ id: "nordnet" })], { nordnet: { "2026-02": 1000, "2026-03": 1100 } }, {})
      ).status
    ).toBe("waiting");
  });
});

describe("pastFlowsTable", () => {
  it("lists investable sources against every past month from the first value", () => {
    const table = pastFlowsTable(
      input(
        [
          source({ id: "nordnet" }),
          source({ id: "kiwisaver", currency: "NZD" }),
          source({ id: "house", investable: false }),
          source({ id: "loan", kind: "debt" }),
        ],
        {
          nordnet: { "2025-12": 1000, "2026-02": 1100, "2026-03": 1200 },
          kiwisaver: { "2026-01": 500 },
          house: { "2025-11": 100000 },
          loan: { "2025-10": -5000 },
        },
        { nordnet: { "2026-02": 50 }, kiwisaver: { "2026-01": 0 } }
      )
    );
    // From Nordnet's first value to February: March is the current month.
    expect(table.months).toEqual(["2025-12", "2026-01", "2026-02"]);
    expect(table.rows.map((r) => r.id)).toEqual(["nordnet", "kiwisaver"]);
    expect(table.rows[0]?.cells).toEqual([
      { month: "2025-12", hasValue: true, flow: null },
      { month: "2026-01", hasValue: false, flow: null },
      { month: "2026-02", hasValue: true, flow: 50 },
    ]);
    expect(table.rows[1]?.cells[1]).toEqual({ month: "2026-01", hasValue: true, flow: 0 });
  });

  it("is empty without a past value", () => {
    expect(
      pastFlowsTable(input([source({ id: "nordnet" })], { nordnet: { "2026-03": 1000 } }, {}))
    ).toEqual({ months: [], rows: [] });
  });
});

describe("buildPerformance, contributions vs growth", () => {
  const contributions = (p: ReturnType<typeof ready>) => {
    if (p.contributions.status !== "ready") throw new Error(p.contributions.reason);
    return p.contributions;
  };

  it("starts from the first value in the range, then adds each month's flow", () => {
    const p = ready(
      buildPerformance(
        input(
          [source({ id: "nordnet" })],
          { nordnet: { "2026-01": 1000, "2026-02": 1300, "2026-03": 1400 } },
          { nordnet: { "2026-02": 200, "2026-03": 0 } }
        )
      )
    );
    expect(contributions(p).sources[0]?.points).toEqual([
      { month: "2026-01", value: 1000, contributions: 1000 },
      { month: "2026-02", value: 1300, contributions: 1200 },
      { month: "2026-03", value: 1400, contributions: 1200 },
    ]);
  });

  it("lowers contributions with a withdrawal", () => {
    const p = ready(
      buildPerformance(
        input(
          [source({ id: "nordnet" })],
          { nordnet: { "2026-01": 1000, "2026-02": 800 } },
          {
            nordnet: { "2026-02": -300 },
          }
        )
      )
    );
    expect(contributions(p).total.points[1]).toEqual({
      month: "2026-02",
      value: 800,
      contributions: 700,
    });
  });

  it("breaks the line from the first month without a flow", () => {
    const p = ready(
      buildPerformance(
        input(
          // Cash has its flows, so the chart isn't waiting.
          [source({ id: "nordnet" }), source({ id: "cash" })],
          {
            nordnet: { "2026-01": 1000, "2026-02": 1100, "2026-03": 1200 },
            cash: { "2026-01": 100, "2026-02": 100 },
          },
          { nordnet: { "2026-03": 0 }, cash: { "2026-02": 0 } }
        )
      )
    );
    expect(contributions(p).sources[0]?.points.map((pt) => pt.contributions)).toEqual([
      1000,
      null,
      null,
    ]);
  });

  it("converts to the home currency and adds the sources up", () => {
    const p = ready(
      buildPerformance(
        input(
          [source({ id: "nordnet" }), source({ id: "sharesies", currency: "NZD" })],
          {
            nordnet: { "2026-02": 1000, "2026-03": 1000 },
            sharesies: { "2026-02": 100, "2026-03": 200 },
          },
          { nordnet: { "2026-03": 0 }, sharesies: { "2026-03": 100 } }
        )
      )
    );
    // Sharesies: 100 NZD at 5 = 500 SEK, then + 100 NZD at 5.5 = 550; value 200 × 5.5 = 1100.
    expect(contributions(p).total.points.at(-1)).toEqual({
      month: "2026-03",
      value: 2100,
      contributions: 2050,
    });
  });
});

describe("buildPerformance, currency vs market", () => {
  it("splits a foreign source's return into market and currency parts that add up", () => {
    const p = ready(
      buildPerformance(
        input(
          [source({ id: "nordnet" }), source({ id: "sharesies", currency: "NZD" })],
          {
            nordnet: { "2026-02": 1000, "2026-03": 1100 },
            sharesies: { "2026-02": 1000, "2026-03": 1050 },
          },
          { nordnet: { "2026-03": 0 }, sharesies: { "2026-03": 0 } }
        )
      )
    );
    if (p.currencyVsMarket.status !== "ready") throw new Error(p.currencyVsMarket.reason);
    // Only the NZD source: Nordnet is in the home currency, so it has no currency part.
    expect(p.currencyVsMarket.sources.map((s) => s.id)).toEqual(["sharesies"]);
    const march = p.currencyVsMarket.sources[0]?.points.at(-1);
    const home = monthOf(p, "sharesies", "2026-03")?.home ?? Number.NaN;
    expect(march?.market).toBeCloseTo(0.05);
    expect((march?.market ?? 0) + (march?.currency ?? 0)).toBeCloseTo(home);
    // 1000 NZD × 5 → 1050 × 5.5: +15.5% in SEK, of which 10.5 points from the rate.
    expect(march?.currency).toBeCloseTo(0.105);
  });

  it("waits when every source is in the home currency", () => {
    const p = ready(
      buildPerformance(
        input(
          [source({ id: "nordnet" })],
          { nordnet: { "2026-02": 1000, "2026-03": 1100 } },
          {
            nordnet: { "2026-03": 0 },
          }
        )
      )
    );
    expect(p.currencyVsMarket.status).toBe("waiting");
  });
});

describe("buildPerformance, drawdown", () => {
  const drawdown = (p: ReturnType<typeof ready>) => {
    if (p.drawdown.status !== "ready") throw new Error(p.drawdown.reason);
    return p.drawdown;
  };

  it("measures the fall from the last peak, and resets at a new one", () => {
    // +10%, −20%, +50%.
    const p = ready(
      buildPerformance(
        input(
          [source({ id: "nordnet" })],
          { nordnet: { "2025-12": 1000, "2026-01": 1100, "2026-02": 880, "2026-03": 1320 } },
          { nordnet: { "2026-01": 0, "2026-02": 0, "2026-03": 0 } }
        )
      )
    );
    const points = drawdown(p).points;
    expect(points.map((pt) => pt.drawdown)).toEqual([0, expect.closeTo(-0.2), 0]);
    expect(drawdown(p).worst).toBeCloseTo(-0.2);
  });

  it("doesn't count a withdrawal as a fall", () => {
    // Half taken out, the rest flat.
    const p = ready(
      buildPerformance(
        input(
          [source({ id: "nordnet" })],
          { nordnet: { "2026-01": 1000, "2026-02": 500 } },
          {
            nordnet: { "2026-02": -500 },
          }
        )
      )
    );
    expect(drawdown(p).worst).toBeCloseTo(0);
  });

  it("carries the index flat through a month without a return", () => {
    const p = ready(
      buildPerformance(
        input(
          [source({ id: "nordnet" })],
          { nordnet: { "2025-12": 1000, "2026-01": 900, "2026-02": 950, "2026-03": 950 } },
          { nordnet: { "2026-01": 0, "2026-03": 0 } }
        )
      )
    );
    expect(drawdown(p).points.map((pt) => pt.index)).toEqual([
      expect.closeTo(0.9),
      expect.closeTo(0.9),
      expect.closeTo(0.9),
    ]);
  });
});

describe("buildPerformance, risk vs return", () => {
  // Twelve months, April 2025 to March 2026, alternating +2% and −1% (13 values).
  const months = Array.from({ length: 13 }, (_, i) => {
    const d = new Date(2025, 2 + i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
  const steady: Record<string, number> = {};
  const zeroFlows: Record<string, number> = {};
  let value = 1000;
  months.forEach((month, i) => {
    if (i > 0) {
      value *= i % 2 === 1 ? 1.02 : 0.99;
      zeroFlows[month] = 0;
    }
    steady[month] = value;
  });

  it("plots a source with 12 monthly returns and lists the others with their count", () => {
    const p = ready(
      buildPerformance(
        input(
          [source({ id: "nordnet" }), source({ id: "kiwisaver" })],
          { nordnet: steady, kiwisaver: { "2026-02": 100, "2026-03": 110 } },
          { nordnet: zeroFlows, kiwisaver: { "2026-03": 0 } },
          { range: "12m" }
        )
      )
    );
    if (p.riskVsReturn.status !== "ready") throw new Error(p.riskVsReturn.reason);
    expect(p.riskVsReturn.points.map((pt) => [pt.id, pt.months])).toEqual([["nordnet", 12]]);
    expect(p.riskVsReturn.points[0]?.return).toBeCloseTo(1.02 ** 6 * 0.99 ** 6 - 1);
    expect(p.riskVsReturn.short).toEqual([{ id: "kiwisaver", name: "kiwisaver", months: 1 }]);
  });

  it("waits below 12 monthly returns", () => {
    const p = ready(
      buildPerformance(
        input(
          [source({ id: "nordnet" })],
          { nordnet: { "2026-02": 100, "2026-03": 110 } },
          {
            nordnet: { "2026-03": 0 },
          }
        )
      )
    );
    expect(p.riskVsReturn.status).toBe("waiting");
  });

  it("annualises the sample standard deviation of monthly returns", () => {
    // Mean 0.01; deviations ±0.01 over 4 returns: variance 0.0004 / 3.
    expect(volatility([0.02, 0, 0.02, 0])).toBeCloseTo(Math.sqrt(0.0004 / 3) * Math.sqrt(12));
  });
});

describe("buildPerformance, allocation over time", () => {
  const tagged = (assetClass: string, percent = 100) => ({
    dimension: "assetClass" as const,
    bucket: assetClass,
    percent,
  });
  const byClass = (buckets: { bucket: string; amount: number }[] | undefined) =>
    Object.fromEntries((buckets ?? []).map((b) => [b.bucket, b.amount]));

  // Nordnet: typed 1000 SEK in February, then a fund (70/30) worth 1100 SEK in March.
  const base = input(
    [
      source({ id: "nordnet", kind: "holdings" }),
      source({ id: "kiwisaver", currency: "NZD", splits: [tagged("equity")] }),
      source({ id: "house", investable: false, splits: [tagged("realEstate")] }),
      source({ id: "loan", kind: "debt" }),
    ],
    {
      nordnet: { "2026-02": 1000, "2026-03": 1100 },
      kiwisaver: { "2026-02": 100, "2026-03": 100 },
      house: { "2026-02": 5000, "2026-03": 5000 },
      loan: { "2026-02": -2000, "2026-03": -2000 },
    },
    { nordnet: { "2026-03": 0 } },
    {
      holdings: [
        {
          id: "fund",
          accountId: "nordnet",
          currency: "SEK",
          splits: [tagged("equity", 70), tagged("bonds", 30)],
        },
      ],
      holdingValues: [{ holdingId: "fund", month: "2026-03", value: 1100 }],
    }
  );

  const allocation = () => {
    const p = ready(buildPerformance(base));
    if (p.allocation.status !== "ready") throw new Error(p.allocation.reason);
    return p.allocation.months;
  };

  it("counts a broker account's typed-only month as untagged, then splits its holdings", () => {
    const [, february, march] = allocation();
    expect(byClass(february?.investable)).toEqual({ untagged: 1000, equity: 500 });
    expect(byClass(march?.investable)).toEqual({
      equity: expect.closeTo(770 + 550),
      bonds: expect.closeTo(330),
    });
  });

  it("keeps non-investable sources in the total picture only, and debts out of both", () => {
    const [, , march] = allocation();
    expect(byClass(march?.total).realEstate).toBe(5000);
    expect(byClass(march?.investable).realEstate).toBeUndefined();
  });

  it("converts each month at its own rate", () => {
    const [, february, march] = allocation();
    // KiwiSaver: 100 NZD at 5 SEK in February, at 5.5 in March.
    expect(byClass(february?.investable).equity).toBeCloseTo(500);
    expect(byClass(march?.investable).equity).toBeCloseTo(770 + 550);
  });
});

describe("holdingSeries", () => {
  it("converts a foreign holding at each month's rate, keeping its own value", () => {
    const series = holdingSeries({
      holdings: [
        { id: "vxus", currency: "NZD" },
        { id: "sold", currency: "SEK" },
      ],
      holdingValues: [
        { holdingId: "vxus", month: "2026-03", value: "200" },
        { holdingId: "vxus", month: "2026-01", value: 100 },
      ],
      monthRates,
      homeCurrency: "SEK",
    });
    expect(series.vxus).toEqual([
      { month: "2026-01", local: 100, home: 500 },
      { month: "2026-02", local: null, home: null },
      { month: "2026-03", local: 200, home: 1100 },
    ]);
    expect(series.sold).toBeUndefined();
  });
});
