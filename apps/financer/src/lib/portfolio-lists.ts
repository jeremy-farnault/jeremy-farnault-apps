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

// "global (unsplit)" joins this list with splits (ticket 07).
export const REGIONS = [
  "oceania",
  "nordics",
  "europeExNordics",
  "northAmerica",
  "asiaPacific",
  "emerging",
] as const;

export type Region = (typeof REGIONS)[number];

export const REGION_LABELS: Record<Region, string> = {
  oceania: "NZ / Oceania",
  nordics: "Nordics",
  europeExNordics: "Europe ex-Nordics",
  northAmerica: "North America",
  asiaPacific: "Japan & developed Asia-Pacific",
  emerging: "Emerging markets",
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

/** A plain tag per dimension: one bucket, or null when the dimension is untagged. */
export type Tags = Record<SplitDimension, string | null>;

/**
 * The plain tags a split's rows make: a dimension with one known bucket at 100% is tagged with
 * it; none, or a split across several, reads as null.
 */
export function tagsOf(
  rows: { dimension: SplitDimension; bucket: string; percent: number }[]
): Tags {
  const tagOf = (dimension: SplitDimension) => {
    const own = rows.filter((r) => r.dimension === dimension);
    const [only] = own;
    return own.length === 1 && only && only.percent === 100 && isBucket(dimension, only.bucket)
      ? only.bucket
      : null;
  };
  return { assetClass: tagOf("assetClass"), region: tagOf("region") };
}
