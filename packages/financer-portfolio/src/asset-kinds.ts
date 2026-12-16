/**
 * What an asset source is: something owned with one value (`asset`), an account whose value is
 * the sum of what it holds (`holdings`), or something owed (`debt`).
 */
export const ASSET_KINDS = ["asset", "holdings", "debt"] as const;

export type AssetKind = (typeof ASSET_KINDS)[number];

export function isAssetKind(value: string): value is AssetKind {
  return (ASSET_KINDS as readonly string[]).includes(value);
}

/** A source's kind as read from the database: anything unknown counts as an asset. */
export function toAssetKind(value: string): AssetKind {
  return isAssetKind(value) ? value : "asset";
}
