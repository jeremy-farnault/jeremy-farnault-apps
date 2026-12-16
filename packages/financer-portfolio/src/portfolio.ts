import type { AssetKind } from "./asset-kinds";
import { type Rates, monthConverter } from "./month-rates";
import {
  ASSET_CLASSES,
  type AssetClass,
  REGIONS,
  SPLIT_DIMENSIONS,
  type SplitDimension,
  TARGET_PROFILE_PERCENTS,
  type TargetProfile,
  UNTAGGED,
  isBucket,
  isCompleteSplit,
  splitsOf,
} from "./portfolio-lists";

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
  /** Its net flow for the month in its currency; null when none is recorded (0 is a recorded zero). */
  flow: number | null;
  splits: SplitRow[];
  /** Its free labels, normalised; only single-value assets carry any. */
  labels: string[];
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
  /** Its free labels, normalised. */
  labels: string[];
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
  /** The user's target mix; null until they pick a profile. */
  target: Target | null;
};

/** The target mix: percent per asset class (a class left out is 0), and the profile it started from. */
export type Target = {
  profile: TargetProfile;
  percents: Partial<Record<AssetClass, number>>;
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
  /**
   * By free label, largest first: a position with several labels counts in each, so the
   * shares can add up past 100%. Empty when nothing in the picture is labelled.
   */
  labels: AllocationBucket[];
  /** What carries no label, in the home currency. */
  unlabelled: number;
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
  /** What's missing for the month, in `CHECKLIST_KINDS` order; empty when it's complete. */
  checklist: ChecklistItem[];
  /** The investable picture against the target; null when there's no target. */
  target: TargetComparison | null;
};

/** Within this many points of its target, a class is on target. */
export const ON_TARGET_POINTS = 2;

/** Where a class stands against its target: within the band, short of it, or past it. */
export type TargetState = "on" | "under" | "over";

/** One asset class against its target, in the investable picture. */
export type TargetClass = {
  assetClass: AssetClass;
  /** Its target share, as a fraction. */
  target: number;
  /** Its share of the tagged investable value, as a fraction. */
  actual: number;
  /** What it holds, in the home currency. */
  amount: number;
  /** Target − actual, in fraction points: positive when it's short. */
  gap: number;
  /** Target share × tagged investable value − what it holds, in the home currency. */
  gapAmount: number;
  state: TargetState;
};

/**
 * The investable picture against the target. Shares are of the tagged investable value only:
 * value with no asset class is left out and reported in `untagged`.
 */
export type TargetComparison = {
  profile: TargetProfile;
  /** Whether the target differs from its profile's numbers ("Custom (from Balanced)"). */
  custom: boolean;
  /** The target's percent per asset class (a class left out is 0), for editing. */
  percents: Partial<Record<AssetClass, number>>;
  /** Tagged investable value, in the home currency: what the shares are of. */
  tagged: number;
  /** Investable value with no asset class, in the home currency, left out of the shares. */
  untagged: number;
  /**
   * Each class with a target above 0 or something held, in the asset-class list's order. A
   * class at 0% that isn't held is left out.
   */
  classes: TargetClass[];
};

/**
 * What the checklist can flag, in the order it lists them: an account with holdings without
 * values this month, an asset or debt without a value this month, an investable source with a
 * value but no net flow, a holding or asset missing a dimension, a split not at 100%, a region
 * left global (unsplit).
 */
export const CHECKLIST_KINDS = [
  "accountWithoutValues",
  "sourceWithoutValue",
  "flowMissing",
  "untagged",
  "splitNotComplete",
  "regionUnsplit",
] as const;

export type ChecklistKind = (typeof CHECKLIST_KINDS)[number];

/** The kinds about a value: a missing holding value, asset value or net flow. The rest are tags. */
const VALUE_KINDS: readonly ChecklistKind[] = [
  "accountWithoutValues",
  "sourceWithoutValue",
  "flowMissing",
];

/**
 * The checklist's heading, telling missing values from tags left to refine, so a tagging gap
 * doesn't send you looking for values: "2 values missing · 4 tags to refine", or
 * "Values all in · 4 tags to refine". Null when nothing is missing.
 */
export function checklistHeading(items: ChecklistItem[]): string | null {
  const values = items.filter((item) => VALUE_KINDS.includes(item.kind)).length;
  const tags = items.length - values;
  if (items.length === 0) return null;
  const valuePart =
    values === 0 ? "Values all in" : `${values} ${values === 1 ? "value" : "values"} missing`;
  const tagPart = tags === 0 ? null : `${tags} ${tags === 1 ? "tag" : "tags"} to refine`;
  return tagPart ? `${valuePart} · ${tagPart}` : valuePart;
}

/** One thing missing for the month, and what it's about. */
export type ChecklistItem = {
  kind: ChecklistKind;
  /** A source (account, asset or debt) or a holding. */
  about: { type: "source" | "holding"; id: string; name: string };
  /** The dimension, for untagged and split items. */
  dimension?: SplitDimension;
};

/** The two pictures the Portfolio tab switches between. */
export const PORTFOLIO_PICTURES = ["total", "investable"] as const;

export type PortfolioPictureName = (typeof PORTFOLIO_PICTURES)[number];

/**
 * A piece of the portfolio: what it's worth in the home currency, its own currency, how it
 * splits, and whether it counts in the investable picture.
 */
type Position = {
  amount: number;
  currency: string;
  splits: SplitRow[];
  labels: string[];
  investable: boolean;
};

/** The home-bias threshold until the user sets their own: 30% of investable equity. */
export const HOME_BIAS_DEFAULT = 0.3;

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
              labels: s.labels,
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
              labels: h.labels,
              investable: account.investable,
            },
          ]
        : [];
    }),
  ];

  const investablePositions = positions.filter((p) => p.investable);
  const investable = picture(investablePositions);
  return {
    total: picture(positions),
    investable,
    homeBias: homeBias(investablePositions, snapshot.homeBiasThreshold),
    checklist: checklist(snapshot),
    target: snapshot.target && compareToTarget(investable, snapshot.target),
  };
}

/** The investable picture's asset classes against the target. */
function compareToTarget(investable: PortfolioPicture, target: Target): TargetComparison {
  const held = new Map(investable.assetClass.map((b) => [b.bucket, b.amount]));
  const untagged = held.get(UNTAGGED) ?? 0;
  const tagged = investable.amount - untagged;
  const classes = ASSET_CLASSES.flatMap((assetClass): TargetClass[] => {
    const share = (target.percents[assetClass] ?? 0) / 100;
    const amount = held.get(assetClass) ?? 0;
    if (share === 0 && amount === 0) return [];
    const actual = tagged === 0 ? 0 : amount / tagged;
    const gap = share - actual;
    const state = Math.abs(gap) * 100 <= ON_TARGET_POINTS ? "on" : gap > 0 ? "under" : "over";
    return [
      { assetClass, target: share, actual, amount, gap, gapAmount: share * tagged - amount, state },
    ];
  });
  return {
    profile: target.profile,
    custom: isCustomTarget(target),
    percents: target.percents,
    tagged,
    untagged,
    classes,
  };
}

/** Whether a target's percents differ from those of the profile it started from. */
export function isCustomTarget(target: Target): boolean {
  const profile = TARGET_PROFILE_PERCENTS[target.profile];
  return ASSET_CLASSES.some(
    (assetClass) =>
      Math.abs((target.percents[assetClass] ?? 0) - (profile[assetClass] ?? 0)) > 0.0005
  );
}

/**
 * What's missing for the month. Every source needs its value; only investable ones need their
 * tags. A holding is checked only when it has a value this month (one sold or not entered yet
 * doesn't count); a single-value asset is checked whether or not it has one, since its tags
 * don't depend on the month.
 */
function checklist(snapshot: PortfolioSnapshot): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  const valuedHoldings = snapshot.holdings.filter((h) => h.value !== null);

  for (const s of snapshot.sources) {
    const about = { type: "source" as const, id: s.id, name: s.name };
    if (s.kind === "holdings" && !valuedHoldings.some((h) => h.accountId === s.id)) {
      items.push({ kind: "accountWithoutValues", about });
    }
    if (s.kind !== "holdings" && s.value === null) {
      items.push({ kind: "sourceWithoutValue", about });
    }
    // Without its flow, the month has no return: a forgotten deposit must never read as growth.
    if (s.kind !== "debt" && s.investable && s.value !== null && s.flow === null) {
      items.push({ kind: "flowMissing", about });
    }
  }

  // Tags are checked only where they steer something: investable assets and the holdings of
  // investable accounts. Values are checked on every source, above.
  const accountIds = new Set(
    snapshot.sources.filter((s) => s.kind === "holdings" && s.investable).map((s) => s.id)
  );
  const tagged = [
    ...valuedHoldings
      .filter((h) => accountIds.has(h.accountId))
      .map((h) => ({
        about: { type: "holding" as const, id: h.id, name: h.name },
        rows: h.splits,
      })),
    ...snapshot.sources
      .filter((s) => s.kind === "asset" && s.investable)
      .map((s) => ({ about: { type: "source" as const, id: s.id, name: s.name }, rows: s.splits })),
  ];
  for (const { about, rows } of tagged) {
    const splits = splitsOf(rows);
    for (const dimension of SPLIT_DIMENSIONS) {
      const parts = splits[dimension];
      if (parts.length === 0) items.push({ kind: "untagged", about, dimension });
      else if (!isCompleteSplit(parts)) items.push({ kind: "splitNotComplete", about, dimension });
    }
    if (splits.region.some((p) => p.bucket === "global")) {
      items.push({ kind: "regionUnsplit", about, dimension: "region" });
    }
  }

  return items.sort((a, b) => CHECKLIST_KINDS.indexOf(a.kind) - CHECKLIST_KINDS.indexOf(b.kind));
}

function picture(positions: Position[]): PortfolioPicture {
  const amount = positions.reduce((sum, p) => sum + p.amount, 0);
  const byCurrency = new Map<string, number>();
  const byLabel = new Map<string, number>();
  let unlabelled = 0;
  for (const p of positions) {
    byCurrency.set(p.currency, (byCurrency.get(p.currency) ?? 0) + p.amount);
    if (p.labels.length === 0) unlabelled += p.amount;
    for (const label of p.labels) byLabel.set(label, (byLabel.get(label) ?? 0) + p.amount);
  }
  return {
    amount,
    assetClass: allocate(positions, "assetClass", ASSET_CLASSES, amount),
    region: allocate(positions, "region", REGIONS, amount),
    currency: buckets(byCurrency, [...byCurrency.keys()], amount).sort(
      (a, b) => b.amount - a.amount
    ),
    labels: buckets(byLabel, [...byLabel.keys()], amount).sort((a, b) => b.amount - a.amount),
    unlabelled: byLabel.size === 0 ? 0 : unlabelled,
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

/** One asset class's part of a contribution. */
export type ContributionLine = {
  assetClass: AssetClass;
  /** What to buy, in whole units of the home currency. */
  amount: number;
  /** Its share of the tagged investable value after buying, as a fraction. */
  after: number;
  /** Its target share, as a fraction. */
  target: number;
};

/** How to split a contribution across asset classes, buying only. */
export type ContributionSplit = {
  /** Each class that gets money, in the asset-class list's order; they add up to the amount. */
  lines: ContributionLine[];
  /**
   * When this contribution can't bring every targeted class up to its target without selling:
   * the total needed, and roughly how many contributions of this size that is (no growth).
   */
  short: { needed: number; contributions: number } | null;
};

/**
 * Splits a contribution (in the home currency, rounded to whole units) across asset classes,
 * buying only. Each class's shortfall is its target share of the value after the contribution,
 * minus what it holds. When the amount covers every shortfall, each gets its shortfall and the
 * rest is spread by the target; otherwise each gets the same fraction of its shortfall. A class
 * over its target, or at 0%, gets nothing.
 */
export function splitContribution(comparison: TargetComparison, amount: number): ContributionSplit {
  const total = Math.round(amount);
  if (!(total > 0)) return { lines: [], short: null };

  const held = new Map(comparison.classes.map((c) => [c.assetClass, c.amount]));
  const targets = ASSET_CLASSES.map((assetClass) => ({
    assetClass,
    target: (comparison.percents[assetClass] ?? 0) / 100,
    held: held.get(assetClass) ?? 0,
  }));
  const after = comparison.tagged + total;
  const shortfalls = targets.map((c) => Math.max(0, c.target * after - c.held));
  const sum = shortfalls.reduce((s, x) => s + x, 0);
  const raw = targets.map((c, i) => {
    const shortfall = shortfalls[i] ?? 0;
    return sum <= total ? shortfall + (total - sum) * c.target : (shortfall * total) / sum;
  });

  // Whole units: floor each, then hand the leftover units to the largest fractional parts.
  const floors = raw.map(Math.floor);
  let leftover = total - floors.reduce((s, x) => s + x, 0);
  const byFraction = raw
    .map((x, i) => ({ i, fraction: x - Math.floor(x) }))
    .filter(({ i }) => (raw[i] ?? 0) > 0)
    .sort((a, b) => b.fraction - a.fraction);
  for (const { i } of byFraction) {
    if (leftover <= 0) break;
    floors[i] = (floors[i] ?? 0) + 1;
    leftover -= 1;
  }

  const lines = targets.flatMap((c, i): ContributionLine[] => {
    const buy = floors[i] ?? 0;
    return buy > 0
      ? [{ assetClass: c.assetClass, amount: buy, after: (c.held + buy) / after, target: c.target }]
      : [];
  });

  // The value every targeted class needs to be at or under its target without selling.
  const reach = Math.max(0, ...targets.filter((c) => c.target > 0).map((c) => c.held / c.target));
  const needed = Math.ceil(reach - comparison.tagged);
  const short = needed > total ? { needed, contributions: Math.ceil(needed / total) } : null;
  return { lines, short };
}
