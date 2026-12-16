/**
 * The fixed lists holdings and single-value assets are tagged from, one per dimension. Stored
 * as text in the splits table; a value not in the list counts as untagged.
 */
export const ASSET_CLASSES = [
  "equity",
  "bonds",
  "cash",
  "realEstate",
  "commodities",
  "crypto",
  "private",
] as const;

export type AssetClass = (typeof ASSET_CLASSES)[number];

export const ASSET_CLASS_LABELS: Record<AssetClass, string> = {
  equity: "Equity",
  bonds: "Bonds",
  cash: "Cash",
  realEstate: "Real estate",
  commodities: "Commodities",
  crypto: "Crypto",
  private: "Private / business",
};

/** Short names for a split shown as one line ("Equity 80 · Bonds 20"). */
export const ASSET_CLASS_SHORT_LABELS: Record<AssetClass, string> = {
  equity: "Equity",
  bonds: "Bonds",
  cash: "Cash",
  realEstate: "Real est.",
  commodities: "Comm.",
  crypto: "Crypto",
  private: "Private",
};

/** `global` is a placeholder for a fund spanning the world whose split isn't entered yet. */
export const REGIONS = [
  "oceania",
  "nordics",
  "europeExNordics",
  "northAmerica",
  "asiaPacific",
  "emerging",
  "global",
] as const;

export type Region = (typeof REGIONS)[number];

export const REGION_LABELS: Record<Region, string> = {
  oceania: "NZ / Oceania",
  nordics: "Nordics",
  europeExNordics: "Europe ex-Nordics",
  northAmerica: "North America",
  asiaPacific: "Japan & developed Asia-Pacific",
  emerging: "Emerging markets",
  global: "Global (unsplit)",
};

/** Short names for a split shown as one line ("NA 60 · EU 25 · EM 15"). */
export const REGION_SHORT_LABELS: Record<Region, string> = {
  oceania: "NZ",
  nordics: "Nordics",
  europeExNordics: "EU",
  northAmerica: "NA",
  asiaPacific: "APAC",
  emerging: "EM",
  global: "Global",
};

/** What a split describes: a holding's or an asset's asset class, or its region. */
export const SPLIT_DIMENSIONS = ["assetClass", "region"] as const;

export type SplitDimension = (typeof SPLIT_DIMENSIONS)[number];

/** The bucket for value with no tag in a dimension. */
export const UNTAGGED = "untagged";

export const UNTAGGED_LABEL = "Untagged";

export function isAssetClass(value: string): value is AssetClass {
  return (ASSET_CLASSES as readonly string[]).includes(value);
}

export function isRegion(value: string): value is Region {
  return (REGIONS as readonly string[]).includes(value);
}

/** Whether a bucket belongs to a dimension's list. */
export function isBucket(dimension: SplitDimension, value: string): boolean {
  return dimension === "assetClass" ? isAssetClass(value) : isRegion(value);
}

/** One bucket of a split and its share in percent. */
export type SplitPart = { bucket: string; percent: number };

/**
 * A holding's or an asset's splits, per dimension: no parts is untagged, one part at 100 is a
 * plain tag, several parts are a split.
 */
export type Splits = Record<SplitDimension, SplitPart[]>;

export const NO_SPLITS: Splits = { assetClass: [], region: [] };

/** A split's rows grouped by dimension, in the order they came; unknown buckets are left out. */
export function splitsOf(rows: ({ dimension: SplitDimension } & SplitPart)[]): Splits {
  const partsOf = (dimension: SplitDimension) =>
    rows
      .filter((r) => r.dimension === dimension && isBucket(dimension, r.bucket))
      .map(({ bucket, percent }) => ({ bucket, percent }));
  return { assetClass: partsOf("assetClass"), region: partsOf("region") };
}

/** The sum of a split's percentages. */
export function splitSum(parts: SplitPart[]): number {
  return parts.reduce((sum, p) => sum + p.percent, 0);
}

/** Whether a dimension's parts are complete: tagged, and summing to 100%. */
export function isCompleteSplit(parts: SplitPart[]): boolean {
  return parts.length > 0 && Math.abs(splitSum(parts) - 100) < 0.001;
}

/** The starting points a target is picked from. */
export const TARGET_PROFILES = ["conservative", "balanced", "growth"] as const;

export type TargetProfile = (typeof TARGET_PROFILES)[number];

export const TARGET_PROFILE_LABELS: Record<TargetProfile, string> = {
  conservative: "Conservative",
  balanced: "Balanced",
  growth: "Growth",
};

/**
 * Each profile's percent per asset class; a class left out is 0. Real estate, crypto and
 * private stay at 0: land and a home aren't investable.
 */
export const TARGET_PROFILE_PERCENTS: Record<TargetProfile, Partial<Record<AssetClass, number>>> = {
  conservative: { equity: 30, bonds: 50, cash: 15, commodities: 5 },
  balanced: { equity: 60, bonds: 30, cash: 7, commodities: 3 },
  growth: { equity: 85, bonds: 10, cash: 3, commodities: 2 },
};

export function isTargetProfile(value: string): value is TargetProfile {
  return (TARGET_PROFILES as readonly string[]).includes(value);
}

/** At most this many labels on one holding or asset, each at most `MAX_LABEL_LENGTH` long. */
export const MAX_LABELS = 10;
export const MAX_LABEL_LENGTH = 30;

/**
 * Free labels as they're stored: trimmed, inner spaces collapsed, lower case, empty ones and
 * repeats dropped, in the order given. Labels never enter the allocation maths.
 */
export function normalizeLabels(labels: readonly string[]): string[] {
  const seen = new Set<string>();
  for (const label of labels) {
    const clean = label.trim().replace(/\s+/g, " ").toLowerCase();
    if (clean) seen.add(clean);
  }
  return [...seen];
}

/** Labels typed as one comma-separated line ("kids, emergency"), normalised. */
export function parseLabels(text: string): string[] {
  return normalizeLabels(text.split(","));
}
