import { describe, expect, it } from "vitest";
import {
  type ChecklistItem,
  type PortfolioSnapshot,
  type SnapshotHolding,
  type SnapshotSource,
  type SplitRow,
  type TargetClass,
  buildPortfolio,
  checklistHeading,
  isCustomTarget,
  splitContribution,
} from "./portfolio";

// USD-based rates, as the month rates are stored.
const rates = { USD: 1, SEK: 10, NZD: 2, EUR: 0.8 };

const tag = (assetClass?: string, region?: string): SplitRow[] => [
  ...(assetClass ? [{ dimension: "assetClass" as const, bucket: assetClass, percent: 100 }] : []),
  ...(region ? [{ dimension: "region" as const, bucket: region, percent: 100 }] : []),
];

function source(partial: Partial<SnapshotSource> & Pick<SnapshotSource, "id">): SnapshotSource {
  return {
    name: partial.id,
    kind: "asset",
    currency: "SEK",
    investable: true,
    value: null,
    // A recorded zero, so tests about something else don't flag a missing flow.
    flow: 0,
    splits: [],
    labels: [],
    ...partial,
  };
}

function holding(
  partial: Partial<SnapshotHolding> & Pick<SnapshotHolding, "id" | "accountId">
): SnapshotHolding {
  return {
    name: partial.id,
    currency: "SEK",
    value: null,
    quantity: null,
    splits: [],
    labels: [],
    ...partial,
  };
}

function snapshot(partial: Partial<PortfolioSnapshot>): PortfolioSnapshot {
  return {
    month: "2026-11",
    homeCurrency: "SEK",
    rates,
    sources: [],
    holdings: [],
    homeBiasThreshold: 0.3,
    target: null,
    ...partial,
  };
}

const byBucket = (buckets: { bucket: string; amount: number; share: number }[]) =>
  Object.fromEntries(buckets.map((b) => [b.bucket, { amount: b.amount, share: b.share }]));

describe("buildPortfolio, the total picture by asset class", () => {
  it("adds up two accounts' holdings and tagged single-value assets", () => {
    const { total } = buildPortfolio(
      snapshot({
        sources: [
          source({ id: "nordnet", kind: "holdings", value: 999_999 }),
          source({ id: "sharesies", kind: "holdings", currency: "NZD", value: 999_999 }),
          source({ id: "pension", value: 4000, splits: tag("equity", "nordics") }),
          source({ id: "gold", value: 1000, splits: tag("commodities") }),
        ],
        holdings: [
          holding({ id: "fund", accountId: "nordnet", value: 3000, splits: tag("equity") }),
          holding({ id: "cash", accountId: "nordnet", value: 1000, splits: tag("cash") }),
          holding({ id: "bond", accountId: "sharesies", value: 1000, splits: tag("bonds") }),
        ],
      })
    );

    expect(total.amount).toBeCloseTo(10_000);
    expect(total.assetClass.map((b) => b.bucket)).toEqual([
      "equity",
      "bonds",
      "cash",
      "commodities",
    ]);
    const buckets = byBucket(total.assetClass);
    expect(buckets.equity?.amount).toBeCloseTo(7000);
    expect(buckets.equity?.share).toBeCloseTo(0.7);
    expect(buckets.bonds?.share).toBeCloseTo(0.1);
    expect(buckets.cash?.share).toBeCloseTo(0.1);
    expect(buckets.commodities?.share).toBeCloseTo(0.1);
  });

  it("converts a foreign-currency holding into the home currency at the month's rates", () => {
    const { total } = buildPortfolio(
      snapshot({
        sources: [source({ id: "sharesies", kind: "holdings", currency: "NZD" })],
        holdings: [
          holding({
            id: "etf",
            accountId: "sharesies",
            currency: "USD",
            value: 100,
            splits: tag("equity"),
          }),
        ],
      })
    );

    expect(total.amount).toBeCloseTo(1000);
    expect(byBucket(total.assetClass).equity?.amount).toBeCloseTo(1000);
  });

  it("puts value without an asset class in untagged, last", () => {
    const { total } = buildPortfolio(
      snapshot({
        sources: [
          source({ id: "land", value: 3000, splits: tag(undefined, "oceania") }),
          source({ id: "pension", value: 1000, splits: tag("equity") }),
          source({ id: "account", kind: "holdings" }),
        ],
        holdings: [holding({ id: "new", accountId: "account", value: 1000 })],
      })
    );

    expect(total.assetClass.map((b) => b.bucket)).toEqual(["equity", "untagged"]);
    expect(byBucket(total.assetClass).untagged?.amount).toBeCloseTo(4000);
    expect(byBucket(total.assetClass).untagged?.share).toBeCloseTo(0.8);
  });

  it("leaves debts out", () => {
    const { total } = buildPortfolio(
      snapshot({
        sources: [
          source({ id: "savings", value: 1000, splits: tag("cash") }),
          source({ id: "loan", kind: "debt", value: -5000 }),
        ],
      })
    );

    expect(total.amount).toBeCloseTo(1000);
    expect(total.assetClass).toEqual([{ bucket: "cash", amount: 1000, share: 1 }]);
  });

  it("values an account from its holdings, not its stored entry", () => {
    const { total } = buildPortfolio(
      snapshot({
        sources: [source({ id: "nordnet", kind: "holdings", value: 12_345 })],
        holdings: [
          holding({ id: "fund", accountId: "nordnet", value: 2000, splits: tag("equity") }),
          holding({ id: "sold", accountId: "nordnet", value: null, splits: tag("equity") }),
        ],
      })
    );

    expect(total.amount).toBeCloseTo(2000);
  });

  it("leaves out sources without a value this month and has no buckets when empty", () => {
    const { total } = buildPortfolio(
      snapshot({ sources: [source({ id: "pension", splits: tag("equity") })] })
    );

    expect(total.amount).toBe(0);
    expect(total.assetClass).toEqual([]);
  });
});

describe("buildPortfolio, the investable picture", () => {
  const month = snapshot({
    sources: [
      source({ id: "pension", value: 4000, splits: tag("equity") }),
      source({ id: "land", value: 5000, investable: false, splits: tag("realEstate") }),
      source({ id: "nordnet", kind: "holdings" }),
      source({ id: "house-fund", kind: "holdings", investable: false }),
      source({ id: "loan", kind: "debt", investable: false, value: -3000 }),
    ],
    holdings: [
      holding({ id: "fund", accountId: "nordnet", value: 1000, splits: tag("bonds") }),
      holding({ id: "deposit", accountId: "house-fund", value: 2000, splits: tag("cash") }),
    ],
  });

  it("keeps non-investable assets and accounts in the total picture", () => {
    const { total } = buildPortfolio(month);
    expect(total.amount).toBeCloseTo(12_000);
    expect(total.assetClass.map((b) => b.bucket)).toEqual([
      "equity",
      "bonds",
      "cash",
      "realEstate",
    ]);
  });

  it("leaves them out of the investable one, holdings following their account", () => {
    const { investable } = buildPortfolio(month);
    expect(investable.amount).toBeCloseTo(5000);
    expect(investable.assetClass).toEqual([
      { bucket: "equity", amount: 4000, share: 0.8 },
      { bucket: "bonds", amount: 1000, share: 0.2 },
    ]);
  });
});

describe("buildPortfolio, by region and by currency", () => {
  const month = snapshot({
    sources: [
      source({ id: "pension", value: 4000, splits: tag("equity", "nordics") }),
      source({ id: "gold", value: 1000, currency: "USD", splits: tag("commodities") }),
      source({ id: "sharesies", kind: "holdings", currency: "NZD" }),
    ],
    holdings: [
      holding({
        id: "global-fund",
        accountId: "sharesies",
        currency: "NZD",
        value: 200,
        splits: [
          ...tag("equity"),
          { dimension: "region", bucket: "northAmerica", percent: 60 },
          { dimension: "region", bucket: "europeExNordics", percent: 40 },
        ],
      }),
    ],
  });

  it("spreads a region split across regions, untagged value last", () => {
    const { total } = buildPortfolio(month);
    // pension 4000, gold 10 000 (1000 USD), fund 1000 (200 NZD): 15 000 SEK.
    expect(total.amount).toBeCloseTo(15_000);
    expect(total.region.map((b) => b.bucket)).toEqual([
      "nordics",
      "europeExNordics",
      "northAmerica",
      "untagged",
    ]);
    const regions = byBucket(total.region);
    expect(regions.northAmerica?.amount).toBeCloseTo(600);
    expect(regions.europeExNordics?.amount).toBeCloseTo(400);
    expect(regions.untagged?.share).toBeCloseTo(10_000 / 15_000);
  });

  it("splits by each holding's and source's own currency, largest first", () => {
    const { total } = buildPortfolio(month);
    expect(total.currency.map((b) => b.bucket)).toEqual(["USD", "SEK", "NZD"]);
    expect(byBucket(total.currency).NZD?.amount).toBeCloseTo(1000);
  });
});

describe("buildPortfolio, home bias", () => {
  it("is the Nordic share of investable equity, under the threshold", () => {
    const { homeBias } = buildPortfolio(
      snapshot({
        sources: [
          source({ id: "nordic-fund", value: 2000, splits: tag("equity", "nordics") }),
          source({ id: "us-fund", value: 8000, splits: tag("equity", "northAmerica") }),
          // Not equity, so it doesn't count, even Nordic.
          source({ id: "savings", value: 50_000, splits: tag("cash", "nordics") }),
          // Not investable, so it doesn't count either.
          source({
            id: "unlisted",
            value: 50_000,
            investable: false,
            splits: tag("equity", "nordics"),
          }),
        ],
      })
    );
    expect(homeBias.share).toBeCloseTo(0.2);
    expect(homeBias.threshold).toBe(0.3);
    expect(homeBias.over).toBe(false);
  });

  it("warns over the threshold, counting a region split per region", () => {
    const { homeBias } = buildPortfolio(
      snapshot({
        homeBiasThreshold: 0.25,
        sources: [
          source({ id: "us-fund", value: 6000, splits: tag("equity", "northAmerica") }),
          source({
            id: "global-fund",
            value: 4000,
            splits: [
              ...tag("equity"),
              { dimension: "region", bucket: "nordics", percent: 75 },
              { dimension: "region", bucket: "europeExNordics", percent: 25 },
            ],
          }),
        ],
      })
    );
    expect(homeBias.share).toBeCloseTo(0.3);
    expect(homeBias.over).toBe(true);
  });

  it("has no ratio without equity", () => {
    const { homeBias } = buildPortfolio(
      snapshot({
        sources: [source({ id: "savings", value: 1000, splits: tag("cash", "nordics") })],
      })
    );
    expect(homeBias.share).toBeNull();
    expect(homeBias.over).toBe(false);
  });
});

describe("buildPortfolio, splits", () => {
  const assetClass = (bucket: string, percent: number): SplitRow => ({
    dimension: "assetClass",
    bucket,
    percent,
  });
  const region = (bucket: string, percent: number): SplitRow => ({
    dimension: "region",
    bucket,
    percent,
  });

  it("spreads an asset-class split across classes", () => {
    const { total } = buildPortfolio(
      snapshot({
        sources: [
          source({
            id: "mixed-fund",
            value: 1000,
            splits: [assetClass("equity", 80), assetClass("bonds", 20)],
          }),
        ],
      })
    );
    expect(total.assetClass).toEqual([
      { bucket: "equity", amount: 800, share: 0.8 },
      { bucket: "bonds", amount: 200, share: 0.2 },
    ]);
  });

  it("sends what a split under 100% doesn't cover to untagged", () => {
    const { total } = buildPortfolio(
      snapshot({
        sources: [
          source({
            id: "fund",
            value: 1000,
            splits: [region("northAmerica", 60), region("emerging", 15)],
          }),
        ],
      })
    );
    const regions = byBucket(total.region);
    expect(regions.northAmerica?.amount).toBeCloseTo(600);
    expect(regions.emerging?.amount).toBeCloseTo(150);
    expect(regions.untagged?.amount).toBeCloseTo(250);
  });

  it("scales a split over 100% down to 100%", () => {
    const { total } = buildPortfolio(
      snapshot({
        sources: [
          source({
            id: "fund",
            value: 1000,
            splits: [region("northAmerica", 90), region("europeExNordics", 60)],
          }),
        ],
      })
    );
    expect(total.region).toEqual([
      { bucket: "europeExNordics", amount: 400, share: 0.4 },
      { bucket: "northAmerica", amount: 600, share: 0.6 },
    ]);
  });

  it("keeps a fund tagged global (unsplit) in its own region bucket", () => {
    const { total } = buildPortfolio(
      snapshot({ sources: [source({ id: "fund", value: 1000, splits: tag("equity", "global") })] })
    );
    expect(total.region).toEqual([{ bucket: "global", amount: 1000, share: 1 }]);
  });

  it("reads home bias through both splits of a mixed global fund", () => {
    const { homeBias } = buildPortfolio(
      snapshot({
        sources: [
          // 500 of equity, a fifth of it Nordic: 100 of Nordic equity.
          source({
            id: "mixed-fund",
            value: 1000,
            splits: [
              assetClass("equity", 50),
              assetClass("bonds", 50),
              region("nordics", 20),
              region("northAmerica", 80),
            ],
          }),
          source({ id: "us-fund", value: 500, splits: tag("equity", "northAmerica") }),
        ],
      })
    );
    expect(homeBias.share).toBeCloseTo(0.1);
    expect(homeBias.over).toBe(false);
  });
});

describe("buildPortfolio, the this-month checklist", () => {
  const items = (s: PortfolioSnapshot) =>
    buildPortfolio(s).checklist.map((i) =>
      [i.kind, i.about.type, i.about.id, i.dimension].filter(Boolean).join(" ")
    );

  it("flags an account with holdings without values this month", () => {
    expect(
      items(
        snapshot({
          sources: [source({ id: "nordnet", kind: "holdings", value: 5000 })],
          holdings: [
            holding({ id: "fund", accountId: "nordnet", splits: tag("equity", "nordics") }),
          ],
        })
      )
    ).toEqual(["accountWithoutValues source nordnet"]);
  });

  it("flags a single-value asset or a debt without a value this month", () => {
    expect(
      items(
        snapshot({
          sources: [
            source({ id: "pension", splits: tag("equity", "nordics") }),
            source({ id: "loan", kind: "debt" }),
          ],
        })
      )
    ).toEqual(["sourceWithoutValue source pension", "sourceWithoutValue source loan"]);
  });

  it("flags an investable source with a value but no net flow", () => {
    expect(
      items(
        snapshot({
          sources: [
            source({ id: "kiwisaver", value: 9000, flow: null, splits: tag("equity", "oceania") }),
            source({ id: "nordnet", kind: "holdings", value: 5000, flow: null }),
          ],
          holdings: [
            holding({
              id: "fund",
              accountId: "nordnet",
              value: 5000,
              splits: tag("equity", "nordics"),
            }),
          ],
        })
      )
    ).toEqual(["flowMissing source kiwisaver", "flowMissing source nordnet"]);
  });

  it("asks no flow of a debt, a non-investable source, a source without a value, or a recorded 0", () => {
    expect(
      items(
        snapshot({
          sources: [
            source({ id: "loan", kind: "debt", value: -2000, flow: null }),
            source({
              id: "house",
              value: 500000,
              investable: false,
              flow: null,
              splits: tag("realEstate", "oceania"),
            }),
            source({ id: "gold", flow: null, splits: tag("commodities", "europeExNordics") }),
            source({ id: "cash", value: 100, flow: 0, splits: tag("cash", "nordics") }),
          ],
        })
      )
    ).toEqual(["sourceWithoutValue source gold"]);
  });

  it("flags a holding or an asset missing an asset class or a region", () => {
    expect(
      items(
        snapshot({
          sources: [
            source({ id: "nordnet", kind: "holdings" }),
            source({ id: "gold", value: 1000, splits: tag("commodities") }),
          ],
          holdings: [
            holding({
              id: "fund",
              accountId: "nordnet",
              value: 100,
              splits: tag(undefined, "nordics"),
            }),
          ],
        })
      )
    ).toEqual(["untagged holding fund assetClass", "untagged source gold region"]);
  });

  it("flags a split not at 100% and a region left global (unsplit)", () => {
    expect(
      items(
        snapshot({
          sources: [
            source({
              id: "fund",
              value: 1000,
              splits: [
                { dimension: "assetClass", bucket: "equity", percent: 70 },
                { dimension: "assetClass", bucket: "bonds", percent: 20 },
                ...tag(undefined, "global"),
              ],
            }),
          ],
        })
      )
    ).toEqual(["splitNotComplete source fund assetClass", "regionUnsplit source fund region"]);
  });

  it("leaves out a holding without a value this month, and debts' tags", () => {
    expect(
      items(
        snapshot({
          sources: [
            source({ id: "nordnet", kind: "holdings" }),
            source({ id: "loan", kind: "debt", value: -1000 }),
          ],
          holdings: [
            holding({
              id: "fund",
              accountId: "nordnet",
              value: 100,
              splits: tag("equity", "nordics"),
            }),
            holding({ id: "sold", accountId: "nordnet" }),
          ],
        })
      )
    ).toEqual([]);
  });

  it("checks tags only on investable assets and investable accounts' holdings", () => {
    expect(
      items(
        snapshot({
          sources: [
            source({ id: "prefon", value: 3000, investable: false }),
            source({ id: "fund", value: 1000, splits: tag(undefined, "global") }),
            source({ id: "locked", kind: "holdings", investable: false }),
          ],
          holdings: [holding({ id: "inside", accountId: "locked", value: 500 })],
        })
      )
    ).toEqual(["untagged source fund assetClass", "regionUnsplit source fund region"]);
  });

  it("still flags a missing value on a non-investable source or account", () => {
    expect(
      items(
        snapshot({
          sources: [
            source({ id: "prefon", investable: false }),
            source({ id: "locked", kind: "holdings", investable: false }),
          ],
          holdings: [holding({ id: "inside", accountId: "locked" })],
        })
      )
    ).toEqual(["accountWithoutValues source locked", "sourceWithoutValue source prefon"]);
  });

  it("is empty for a complete month", () => {
    expect(
      buildPortfolio(
        snapshot({
          sources: [
            source({ id: "nordnet", kind: "holdings" }),
            source({ id: "pension", value: 4000, splits: tag("equity", "nordics") }),
            source({ id: "loan", kind: "debt", value: -1000 }),
          ],
          holdings: [
            holding({
              id: "fund",
              accountId: "nordnet",
              value: 100,
              splits: [
                ...tag("equity"),
                { dimension: "region", bucket: "northAmerica", percent: 60 },
                { dimension: "region", bucket: "europeExNordics", percent: 40 },
              ],
            }),
          ],
        })
      ).checklist
    ).toEqual([]);
  });
});

describe("buildPortfolio, target vs actual", () => {
  const balanced = {
    profile: "balanced" as const,
    percents: { equity: 60, bonds: 30, cash: 7, commodities: 3 },
  };
  const byClass = (classes: TargetClass[]): Partial<Record<string, TargetClass>> =>
    Object.fromEntries(classes.map((c) => [c.assetClass, c]));

  it("has no comparison without a target", () => {
    const { target } = buildPortfolio(
      snapshot({ sources: [source({ id: "fund", value: 1000, splits: tag("equity") })] })
    );
    expect(target).toBeNull();
  });

  it("compares the investable picture's asset classes with the target", () => {
    const { target } = buildPortfolio(
      snapshot({
        target: balanced,
        sources: [
          source({ id: "fund", value: 7000, splits: tag("equity", "global") }),
          source({ id: "bond fund", value: 2000, splits: tag("bonds", "global") }),
          source({ id: "savings", value: 1000, splits: tag("cash", "nordics") }),
        ],
      })
    );
    expect(target?.profile).toBe("balanced");
    expect(target?.tagged).toBe(10000);
    expect(target?.untagged).toBe(0);
    const classes = byClass(target?.classes ?? []);
    expect(Object.keys(classes)).toEqual(["equity", "bonds", "cash", "commodities"]);
    expect(classes.equity).toMatchObject({ target: 0.6, actual: 0.7, amount: 7000, state: "over" });
    expect(classes.equity?.gap).toBeCloseTo(-0.1);
    expect(classes.equity?.gapAmount).toBeCloseTo(-1000);
    expect(classes.bonds).toMatchObject({ actual: 0.2, state: "under" });
    expect(classes.bonds?.gapAmount).toBeCloseTo(1000);
    expect(classes.cash).toMatchObject({ actual: 0.1, state: "over" });
    expect(classes.commodities).toMatchObject({ actual: 0, amount: 0, state: "under" });
    expect(classes.commodities?.gapAmount).toBeCloseTo(300);
  });

  it("leaves non-investable assets out", () => {
    const { target } = buildPortfolio(
      snapshot({
        target: balanced,
        sources: [
          source({ id: "fund", value: 6000, splits: tag("equity") }),
          source({ id: "bonds", value: 4000, splits: tag("bonds") }),
          source({ id: "land", value: 50000, investable: false, splits: tag("realEstate") }),
        ],
      })
    );
    expect(target?.tagged).toBe(10000);
    expect(byClass(target?.classes ?? []).realEstate).toBeUndefined();
    expect(byClass(target?.classes ?? []).equity).toMatchObject({ actual: 0.6, state: "on" });
  });

  it("leaves untagged investable value out of the shares and reports it", () => {
    const { target } = buildPortfolio(
      snapshot({
        target: balanced,
        sources: [
          source({ id: "fund", value: 6000, splits: tag("equity") }),
          source({ id: "bonds", value: 4000, splits: tag("bonds") }),
          source({ id: "mystery", value: 5000, splits: tag(undefined, "nordics") }),
        ],
      })
    );
    expect(target?.untagged).toBe(5000);
    expect(target?.tagged).toBe(10000);
    expect(byClass(target?.classes ?? []).equity?.actual).toBeCloseTo(0.6);
  });

  it("counts a split holding in each of its classes, converted at the month's rates", () => {
    const { target } = buildPortfolio(
      snapshot({
        target: balanced,
        sources: [source({ id: "nordnet", kind: "holdings" })],
        holdings: [
          holding({
            id: "mixed",
            accountId: "nordnet",
            currency: "USD",
            value: 1000,
            splits: [
              { dimension: "assetClass", bucket: "equity", percent: 80 },
              { dimension: "assetClass", bucket: "bonds", percent: 20 },
            ],
          }),
        ],
      })
    );
    const classes = byClass(target?.classes ?? []);
    expect(target?.tagged).toBeCloseTo(10000);
    expect(classes.equity?.amount).toBeCloseTo(8000);
    expect(classes.bonds?.actual).toBeCloseTo(0.2);
  });

  it("is on target within 2 points either way, and under or over past them", () => {
    const { target } = buildPortfolio(
      snapshot({
        target: { profile: "balanced", percents: { equity: 50, bonds: 30, cash: 20 } },
        sources: [
          source({ id: "equity", value: 5150, splits: tag("equity") }),
          source({ id: "bonds", value: 2850, splits: tag("bonds") }),
          source({ id: "cash", value: 2000, splits: tag("cash") }),
        ],
      })
    );
    const classes = byClass(target?.classes ?? []);
    expect(classes.equity?.state).toBe("on");
    expect(classes.bonds?.state).toBe("on");
    expect(classes.cash?.state).toBe("on");

    const { target: drifted } = buildPortfolio(
      snapshot({
        target: { profile: "balanced", percents: { equity: 50, bonds: 50 } },
        sources: [
          source({ id: "equity", value: 5300, splits: tag("equity") }),
          source({ id: "bonds", value: 4700, splits: tag("bonds") }),
        ],
      })
    );
    expect(byClass(drifted?.classes ?? []).equity?.state).toBe("over");
    expect(byClass(drifted?.classes ?? []).bonds?.state).toBe("under");
  });

  it("shows a class held at a 0% target as over, and leaves out one at 0% not held", () => {
    const { target } = buildPortfolio(
      snapshot({
        target: balanced,
        sources: [
          source({ id: "fund", value: 9000, splits: tag("equity") }),
          source({ id: "coins", value: 1000, splits: tag("crypto") }),
        ],
      })
    );
    const classes = byClass(target?.classes ?? []);
    expect(classes.crypto).toMatchObject({ target: 0, actual: 0.1, state: "over" });
    expect(classes.private).toBeUndefined();
  });
});

describe("isCustomTarget", () => {
  it("is false while the target equals its profile", () => {
    expect(
      isCustomTarget({
        profile: "balanced",
        percents: { equity: 60, bonds: 30, cash: 7, commodities: 3 },
      })
    ).toBe(false);
  });

  it("is true once one class differs, and false again when it's changed back", () => {
    expect(
      isCustomTarget({
        profile: "balanced",
        percents: { equity: 55, bonds: 30, cash: 7, commodities: 3, crypto: 5 },
      })
    ).toBe(true);
    expect(
      isCustomTarget({
        profile: "growth",
        percents: { equity: 85, bonds: 10, cash: 3, commodities: 2, crypto: 0 },
      })
    ).toBe(false);
  });

  it("is carried on the comparison, with the target's percents", () => {
    const percents = { equity: 70, bonds: 30 };
    const { target } = buildPortfolio(
      snapshot({
        target: { profile: "balanced", percents },
        sources: [source({ id: "fund", value: 1000, splits: tag("equity") })],
      })
    );
    expect(target?.custom).toBe(true);
    expect(target?.percents).toEqual(percents);
  });
});

describe("splitContribution", () => {
  const balanced = { equity: 60, bonds: 30, cash: 7, commodities: 3 };
  const comparisonFor = (
    held: Partial<Record<string, number>>,
    percents: Partial<Record<string, number>> = balanced
  ) => {
    const { target } = buildPortfolio(
      snapshot({
        target: { profile: "balanced", percents },
        sources: Object.entries(held).map(([assetClass, value]) =>
          source({ id: assetClass, value: value ?? 0, splits: tag(assetClass) })
        ),
      })
    );
    if (!target) throw new Error("expected a comparison");
    return target;
  };
  const amounts = (lines: { assetClass: string; amount: number }[]) =>
    Object.fromEntries(lines.map((l) => [l.assetClass, l.amount]));
  const sum = (lines: { amount: number }[]) => lines.reduce((s, l) => s + l.amount, 0);

  it("fills every shortfall and spreads the rest by the target when the amount covers them", () => {
    // After 10 000: equity 6 000 (holds 6 000), bonds 3 000 (holds 2 000), cash 700 (holds 0),
    // commodities 300 (holds 0). Shortfalls 2 000, leaving 0 to spread.
    const split = splitContribution(comparisonFor({ equity: 6000, bonds: 2000 }), 2000);
    expect(amounts(split.lines)).toEqual({ bonds: 1000, cash: 700, commodities: 300 });
    expect(split.short).toBeNull();

    const big = splitContribution(comparisonFor({ equity: 6000, bonds: 2000 }), 12000);
    // After 20 000: shortfalls equity 6 000, bonds 4 000, cash 1 400, commodities 600 = 12 000.
    expect(amounts(big.lines)).toEqual({
      equity: 6000,
      bonds: 4000,
      cash: 1400,
      commodities: 600,
    });
    const onTarget = splitContribution(
      comparisonFor({ equity: 6000, bonds: 3000, cash: 700, commodities: 300 }),
      1000
    );
    expect(amounts(onTarget.lines)).toEqual({ equity: 600, bonds: 300, cash: 70, commodities: 30 });
  });

  it("gives each class the same fraction of its shortfall when the amount can't cover them", () => {
    // After 11 000: equity 6 600 (holds 9 000, over), bonds 3 300 (holds 0), cash 770,
    // commodities 330. Shortfalls 4 400 for 1 000: each gets 1 000 / 4 400 of its own.
    const split = splitContribution(comparisonFor({ equity: 9000, cash: 1000 }, balanced), 1000);
    expect(split.lines.map((l) => l.assetClass)).toEqual(["bonds", "commodities"]);
    expect(sum(split.lines)).toBe(1000);
    expect(amounts(split.lines).bonds).toBeGreaterThan(amounts(split.lines).commodities ?? 0);
    // Equity at 9 000 is 60% of 15 000: 5 000 more than today's 10 000.
    expect(split.short).toEqual({ needed: 5000, contributions: 5 });
  });

  it("never buys a class over its target or at 0%", () => {
    const split = splitContribution(
      comparisonFor({ equity: 9000, crypto: 1000 }, { equity: 50, bonds: 50 }),
      3000
    );
    expect(Object.keys(amounts(split.lines))).toEqual(["bonds"]);
    expect(amounts(split.lines).bonds).toBe(3000);
  });

  it("rounds to whole units that add up exactly to the amount", () => {
    for (const amount of [1, 7, 999, 1234.4, 10001]) {
      const split = splitContribution(
        comparisonFor(
          { equity: 3333, bonds: 1111, cash: 77 },
          { equity: 33.3, bonds: 33.3, cash: 33.4 }
        ),
        amount
      );
      expect(sum(split.lines)).toBe(Math.round(amount));
      for (const line of split.lines) expect(Number.isInteger(line.amount)).toBe(true);
    }
  });

  it("gives each class's share after buying, next to its target", () => {
    const split = splitContribution(comparisonFor({ equity: 6000, bonds: 2000 }), 2000);
    const bonds = split.lines.find((l) => l.assetClass === "bonds");
    expect(bonds?.after).toBeCloseTo(0.3);
    expect(bonds?.target).toBeCloseTo(0.3);
  });

  it("splits by the target when nothing is tagged yet, and ignores amounts that aren't positive", () => {
    const empty = comparisonFor({});
    expect(amounts(splitContribution(empty, 1000).lines)).toEqual({
      equity: 600,
      bonds: 300,
      cash: 70,
      commodities: 30,
    });
    expect(splitContribution(empty, 0)).toEqual({ lines: [], short: null });
    expect(splitContribution(empty, -50)).toEqual({ lines: [], short: null });
  });
});

describe("checklistHeading", () => {
  const item = (kind: ChecklistItem["kind"], id: string): ChecklistItem => ({
    kind,
    about: { type: "source", id, name: id },
  });

  it("is null when nothing is missing", () => {
    expect(checklistHeading([])).toBeNull();
  });

  it("says values are all in when only tags are left", () => {
    expect(checklistHeading([item("regionUnsplit", "a"), item("regionUnsplit", "b")])).toBe(
      "Values all in · 2 tags to refine"
    );
  });

  it("counts missing values and flows apart from tags", () => {
    expect(
      checklistHeading([
        item("sourceWithoutValue", "a"),
        item("flowMissing", "b"),
        item("untagged", "c"),
      ])
    ).toBe("2 values missing · 1 tag to refine");
  });

  it("leaves tags out when none are left", () => {
    expect(checklistHeading([item("accountWithoutValues", "a")])).toBe("1 value missing");
  });
});

describe("buildPortfolio, totals by label", () => {
  it("totals each label, counts a doubly labelled position in both, and keeps the unlabelled rest", () => {
    const { total } = buildPortfolio(
      snapshot({
        sources: [
          source({ id: "acc", kind: "holdings" }),
          source({ id: "savings", value: 3000, labels: ["emergency"] }),
          source({ id: "gold", value: 1000 }),
        ],
        holdings: [
          holding({ id: "fund", accountId: "acc", value: 6000, labels: ["kids", "ethical"] }),
        ],
      })
    );
    expect(byBucket(total.labels)).toEqual({
      kids: { amount: 6000, share: 0.6 },
      ethical: { amount: 6000, share: 0.6 },
      emergency: { amount: 3000, share: 0.3 },
    });
    expect(total.labels[2]?.bucket).toBe("emergency");
    expect(total.unlabelled).toBe(1000);
  });

  it("has no labels and nothing unlabelled when nothing is labelled", () => {
    const { total } = buildPortfolio(
      snapshot({ sources: [source({ id: "gold", value: 1000, splits: tag("commodities") })] })
    );
    expect(total.labels).toEqual([]);
    expect(total.unlabelled).toBe(0);
  });

  it("follows the investable picture", () => {
    const { investable } = buildPortfolio(
      snapshot({
        sources: [
          source({ id: "house", value: 5000, investable: false, labels: ["home"] }),
          source({ id: "fund", value: 2000, labels: ["kids"] }),
        ],
      })
    );
    expect(byBucket(investable.labels)).toEqual({ kids: { amount: 2000, share: 1 } });
  });
});
