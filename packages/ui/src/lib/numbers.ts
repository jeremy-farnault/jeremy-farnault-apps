// Number formatting shared by the apps, in en-US style ("1,234.50"). Pure.

/** A plain amount with a fixed number of decimals: "1,234.50", or "1,235" with 0. */
export function formatAmount(value: number, decimals = 2): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/**
 * A rounded amount with its currency: "SEK 1,235", "−SEK 1,235" when negative (a real minus
 * sign), "+SEK 1,235" with `signed`, and "—" when there is no value.
 */
export function formatMoney(
  value: number | null | undefined,
  currency: string,
  { signed = false }: { signed?: boolean } = {}
): string {
  if (value == null) return "—";
  const sign = value < 0 ? "−" : signed && value > 0 ? "+" : "";
  return `${sign}${currency} ${Math.round(Math.abs(value)).toLocaleString("en-US")}`;
}

/**
 * A short number for chart axes: "850", "1.5k", "15k", "1.2M". One argument only, so it can be
 * passed straight to a chart's tick formatter.
 */
export function formatCompact(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
  return `${Math.round(value)}`;
}

/** A 0–1 share as a percentage with one decimal: 0.256 → "25.6%". */
export function formatShare(share: number): string {
  return `${(share * 100).toFixed(1)}%`;
}
