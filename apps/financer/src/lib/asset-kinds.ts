import { ActionError } from "@jf/auth/action";
/**
 * What an asset source is: something owned with one value (`asset`), an account whose value is
 * the sum of what it holds (`holdings`), or something owed (`debt`).
 */
export const ASSET_KINDS = ["asset", "holdings", "debt"] as const;

export type AssetKind = (typeof ASSET_KINDS)[number];

export const ASSET_KIND_LABELS: Record<AssetKind, string> = {
  asset: "Asset",
  holdings: "Account with holdings",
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
    throw new ActionError("Value must be a valid number");
  }
  return kind === "debt" && amount !== 0 ? `-${trimmed}` : trimmed;
}

/**
 * Whether changing a source's kind flips the sign of its logged amounts: only crossing between
 * owned (asset, holdings) and owed (debt) does.
 */
export function kindChangeFlipsSign(from: AssetKind, to: AssetKind): boolean {
  return (from === "debt") !== (to === "debt");
}

/**
 * Why a source can't change from one kind to another, or null when it can. An account with
 * holdings can't stop being one while it still has any, or its value would stop adding up.
 */
export function kindChangeRefusal(
  from: AssetKind,
  to: AssetKind,
  hasHoldings: boolean
): string | null {
  if (from === "holdings" && to !== "holdings" && hasHoldings) {
    return "Delete this account's holdings before changing its kind";
  }
  return null;
}
