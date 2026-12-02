/** What an asset source is: something owned, or something owed. */
export const ASSET_KINDS = ["asset", "debt"] as const;

export type AssetKind = (typeof ASSET_KINDS)[number];

export const ASSET_KIND_LABELS: Record<AssetKind, string> = {
  asset: "Asset",
  debt: "Debt",
};

export function isAssetKind(value: string): value is AssetKind {
  return (ASSET_KINDS as readonly string[]).includes(value);
}

/** A source's kind as read from the database: anything unknown counts as an asset. */
export function toAssetKind(value: string): AssetKind {
  return isAssetKind(value) ? value : "asset";
}

/**
 * The value stored for an amount the user typed. Input is always positive; a debt is stored
 * negative, so summing every source gives net worth. Throws on a negative or invalid amount.
 */
export function storedAssetValue(kind: AssetKind, input: string): string {
  const trimmed = input.trim();
  const amount = Number(trimmed);
  if (!trimmed || Number.isNaN(amount) || amount < 0) {
    throw new Error("Value must be a valid number");
  }
  return kind === "debt" && amount !== 0 ? `-${trimmed}` : trimmed;
}
