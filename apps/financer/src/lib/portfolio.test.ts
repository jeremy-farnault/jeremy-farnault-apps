import { describe, expect, it } from "vitest";
import {
  type PortfolioSnapshot,
  type SnapshotHolding,
  type SnapshotSource,
  type SplitRow,
  buildPortfolio,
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
    splits: [],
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
