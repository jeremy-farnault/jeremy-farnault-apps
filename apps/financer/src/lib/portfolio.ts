import type { AssetKind } from "./asset-kinds";
import { type Rates, monthConverter } from "./month-rates";
import { ASSET_CLASSES, type SplitDimension, UNTAGGED, isBucket } from "./portfolio-lists";

/** One row of a split: a bucket of a dimension and its share in percent (a tag is one at 100). */
export type SplitRow = { dimension: SplitDimension; bucket: string; percent: number };

/** An asset source as the month snapshot sees it. */
export type SnapshotSource = {
  id: string;
  name: string;
  kind: AssetKind;
  currency: string;
  /** Counts in the investable picture; an account's holdings follow it. */
  investable: boolean;
  /** Its stored value for the month in its currency (signed: a debt's is negative); null when none. */
  value: number | null;
  splits: SplitRow[];
};

/** A holding as the month snapshot sees it. */
export type SnapshotHolding = {
  id: string;
  /** The account with holdings it belongs to. */
  accountId: string;
  name: string;
  currency: string;
  /** Its market value for the month in its currency; null when it has none that month. */
  value: number | null;
  quantity: number | null;
  splits: SplitRow[];
};

/** Everything the Portfolio tab computes from, for one month. */
export type PortfolioSnapshot = {
  month: string;
  homeCurrency: string;
  /** The month's rates (the live ones for the current month). */
  rates: Rates;
  sources: SnapshotSource[];
  holdings: SnapshotHolding[];
};

/** One bucket of an allocation: its amount in the home currency and its share of the picture. */
export type AllocationBucket = { bucket: string; amount: number; share: number };

/** One picture of the portfolio: its value in the home currency and its allocations. */
export type PortfolioPicture = {
  amount: number;
  assetClass: AllocationBucket[];
};

export type Portfolio = {
  /** Everything owned: single-value assets and the holdings of every account. Debts are out. */
  total: PortfolioPicture;
  /** What can be steered: investable assets and the holdings of investable accounts. */
  investable: PortfolioPicture;
};

/** The two pictures the Portfolio tab switches between. */
export const PORTFOLIO_PICTURES = ["total", "investable"] as const;

export type PortfolioPictureName = (typeof PORTFOLIO_PICTURES)[number];

/**
 * A piece of the portfolio: what it's worth in the home currency, how it splits, and whether
 * it counts in the investable picture.
 */
type Position = { amount: number; splits: SplitRow[]; investable: boolean };

/**
 * The month's portfolio from its snapshot. An account with holdings counts as its holdings,
 * each converted at the month's rates, never as its stored value; debts never count.
 */
export function buildPortfolio(snapshot: PortfolioSnapshot): Portfolio {
  const toHome = monthConverter({ [snapshot.month]: snapshot.rates }, snapshot.homeCurrency);
  const convert = (value: number, currency: string) => toHome(value, currency, snapshot.month);

  const accounts = new Map(
    snapshot.sources.filter((s) => s.kind === "holdings").map((s) => [s.id, s])
  );
  const positions: Position[] = [
    ...snapshot.sources.flatMap((s) =>
      s.kind === "asset" && s.value !== null
        ? [{ amount: convert(s.value, s.currency), splits: s.splits, investable: s.investable }]
        : []
    ),
    ...snapshot.holdings.flatMap((h) => {
      const account = accounts.get(h.accountId);
      return account && h.value !== null
        ? [
            {
              amount: convert(h.value, h.currency),
              splits: h.splits,
              investable: account.investable,
            },
          ]
        : [];
    }),
  ];

  return {
    total: picture(positions),
    investable: picture(positions.filter((p) => p.investable)),
  };
}

function picture(positions: Position[]): PortfolioPicture {
  const amount = positions.reduce((sum, p) => sum + p.amount, 0);
  return { amount, assetClass: allocate(positions, "assetClass", ASSET_CLASSES, amount) };
}

/**
 * Spreads each position over a dimension's buckets by its split. What a split doesn't cover
 * (no tag, or rows under 100%) goes to `untagged`; rows over 100% are scaled down to 100%.
 * Buckets come in the list's order, `untagged` last; empty ones are left out.
 */
function allocate(
  positions: Position[],
  dimension: SplitDimension,
  order: readonly string[],
  total: number
): AllocationBucket[] {
  const amounts = new Map<string, number>();
  const add = (bucket: string, amount: number) =>
    amounts.set(bucket, (amounts.get(bucket) ?? 0) + amount);

  for (const position of positions) {
    const rows = position.splits.filter(
      (r) => r.dimension === dimension && r.percent > 0 && isBucket(dimension, r.bucket)
    );
    const sum = rows.reduce((s, r) => s + r.percent, 0);
    const scale = sum > 100 ? 100 / sum : 1;
    for (const row of rows) add(row.bucket, (position.amount * row.percent * scale) / 100);
    if (sum < 100) add(UNTAGGED, (position.amount * (100 - sum)) / 100);
  }

  return [...order, UNTAGGED].flatMap((bucket) => {
    const amount = amounts.get(bucket) ?? 0;
    if (amount === 0) return [];
    return [{ bucket, amount, share: total === 0 ? 0 : amount / total }];
  });
}
