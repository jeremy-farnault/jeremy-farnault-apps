import type { AssetKind } from "./asset-kinds";
import { type Rates, monthConverter } from "./month-rates";
import { ASSET_CLASSES, REGIONS, type SplitDimension, UNTAGGED, isBucket } from "./portfolio-lists";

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
  /** The Nordic share of investable equity above which home bias warns, as a fraction. */
  homeBiasThreshold: number;
};

/** One bucket of an allocation: its amount in the home currency and its share of the picture. */
export type AllocationBucket = { bucket: string; amount: number; share: number };

/** One picture of the portfolio: its value in the home currency and its allocations. */
export type PortfolioPicture = {
  amount: number;
  assetClass: AllocationBucket[];
  region: AllocationBucket[];
  /** By each holding's own currency, or the single-value source's; largest first. */
  currency: AllocationBucket[];
};

/** How much of the investable equity sits in the Nordics, where home is. */
export type HomeBias = {
  /** Nordic equity ÷ all equity; null when the investable picture holds no equity. */
  share: number | null;
  threshold: number;
  over: boolean;
};

export type Portfolio = {
  /** Everything owned: single-value assets and the holdings of every account. Debts are out. */
  total: PortfolioPicture;
  /** What can be steered: investable assets and the holdings of investable accounts. */
  investable: PortfolioPicture;
  homeBias: HomeBias;
};

/** The two pictures the Portfolio tab switches between. */
export const PORTFOLIO_PICTURES = ["total", "investable"] as const;

export type PortfolioPictureName = (typeof PORTFOLIO_PICTURES)[number];

/**
 * A piece of the portfolio: what it's worth in the home currency, its own currency, how it
 * splits, and whether it counts in the investable picture.
 */
type Position = { amount: number; currency: string; splits: SplitRow[]; investable: boolean };

/** The Nordics: home, for home bias. */
const HOME_REGION = "nordics";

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
        ? [
            {
              amount: convert(s.value, s.currency),
              currency: s.currency,
              splits: s.splits,
              investable: s.investable,
            },
          ]
        : []
    ),
    ...snapshot.holdings.flatMap((h) => {
      const account = accounts.get(h.accountId);
      return account && h.value !== null
        ? [
            {
              amount: convert(h.value, h.currency),
              currency: h.currency,
              splits: h.splits,
              investable: account.investable,
            },
          ]
        : [];
    }),
  ];

  const investable = positions.filter((p) => p.investable);
  return {
    total: picture(positions),
    investable: picture(investable),
    homeBias: homeBias(investable, snapshot.homeBiasThreshold),
  };
}

function picture(positions: Position[]): PortfolioPicture {
  const amount = positions.reduce((sum, p) => sum + p.amount, 0);
  const byCurrency = new Map<string, number>();
  for (const p of positions)
    byCurrency.set(p.currency, (byCurrency.get(p.currency) ?? 0) + p.amount);
  return {
    amount,
    assetClass: allocate(positions, "assetClass", ASSET_CLASSES, amount),
    region: allocate(positions, "region", REGIONS, amount),
    currency: buckets(byCurrency, [...byCurrency.keys()], amount).sort(
      (a, b) => b.amount - a.amount
    ),
  };
}

/**
 * Nordic equity ÷ all equity. A position counts as equity by its asset-class share, and as
 * Nordic by its region share, so a fund split across regions counts per region.
 */
function homeBias(positions: Position[], threshold: number): HomeBias {
  let equity = 0;
  let homeEquity = 0;
  for (const p of positions) {
    const asEquity = p.amount * (fractions(p, "assetClass").get("equity") ?? 0);
    equity += asEquity;
    homeEquity += asEquity * (fractions(p, "region").get(HOME_REGION) ?? 0);
  }
  const share = equity > 0 ? homeEquity / equity : null;
  return { share, threshold, over: share !== null && share > threshold };
}

/**
 * The fraction of a position in each bucket of a dimension, by its split. What the split
 * doesn't cover (no tag, or rows under 100%) is `untagged`; rows over 100% are scaled down.
 */
function fractions(position: Position, dimension: SplitDimension): Map<string, number> {
  const rows = position.splits.filter(
    (r) => r.dimension === dimension && r.percent > 0 && isBucket(dimension, r.bucket)
  );
  const sum = rows.reduce((s, r) => s + r.percent, 0);
  const scale = sum > 100 ? 100 / sum : 1;
  const result = new Map<string, number>();
  for (const row of rows) {
    result.set(row.bucket, (result.get(row.bucket) ?? 0) + (row.percent * scale) / 100);
  }
  if (sum < 100) result.set(UNTAGGED, (100 - sum) / 100);
  return result;
}

/**
 * Spreads each position over a dimension's buckets by its split. Buckets come in the list's
 * order, `untagged` last; empty ones are left out.
 */
function allocate(
  positions: Position[],
  dimension: SplitDimension,
  order: readonly string[],
  total: number
): AllocationBucket[] {
  const amounts = new Map<string, number>();
  for (const position of positions) {
    for (const [bucket, fraction] of fractions(position, dimension)) {
      amounts.set(bucket, (amounts.get(bucket) ?? 0) + position.amount * fraction);
    }
  }
  return buckets(amounts, [...order, UNTAGGED], total);
}

function buckets(
  amounts: Map<string, number>,
  order: readonly string[],
  total: number
): AllocationBucket[] {
  return order.flatMap((bucket) => {
    const amount = amounts.get(bucket) ?? 0;
    if (amount === 0) return [];
    return [{ bucket, amount, share: total === 0 ? 0 : amount / total }];
  });
}
