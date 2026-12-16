import type { SupportedCurrency } from "@jf/db";
import type { AssetClass, Region } from "@jf/financer-portfolio";

/** The currencies Financer offers: the fleet's supported ones, in alphabetical order. */
export const CURRENCIES = [
  "AUD",
  "CAD",
  "EUR",
  "GBP",
  "JPY",
  "NZD",
  "SEK",
  "USD",
] as const satisfies readonly SupportedCurrency[];

export const CURRENCY_FLAGS: Record<(typeof CURRENCIES)[number], string> = {
  AUD: "🇦🇺",
  CAD: "🇨🇦",
  EUR: "🇪🇺",
  GBP: "🇬🇧",
  JPY: "🇯🇵",
  NZD: "🇳🇿",
  SEK: "🇸🇪",
  USD: "🇺🇸",
};

/** The series colour for an item without one. */
// dark-mode-fixed: a fixed swatch like the stored series colours, the same in both modes.
export const FALLBACK_COLOR = "var(--grey-400)";

export const ASSET_SOURCE_COLORS = [
  "var(--blue-400)",
  "var(--green-400)",
  "var(--teal-400)",
  "var(--moss-400)",
  "var(--beige-400)",
  "var(--yellow-400)",
  "var(--yellow-600)",
  "var(--magenta-400)",
  "var(--red-400)",
  "var(--red-600)",
] as const;

export const INCOME_SOURCE_COLORS = [
  "var(--purple-400)",
  "var(--teal-400)",
  "var(--yellow-400)",
  "var(--yellow-600)",
  "var(--red-400)",
  "var(--red-600)",
  "var(--blue-400)",
  "var(--green-400)",
  "var(--magenta-400)",
  "var(--moss-400)",
] as const;

export const CATEGORY_COLORS: Record<string, string> = {
  Entertainment: "var(--purple-400)",
  Everyday: "var(--blue-400)",
  Groceries: "var(--green-400)",
  Health: "var(--teal-400)",
  Housing: "var(--moss-400)",
  "Presents & Hobbies": "var(--magenta-400)",
  Restaurant: "var(--yellow-400)",
  Transport: "var(--taupe-400)",
  Other: "var(--beige-400)",
};

export const SPENDING_CATEGORY_COLORS = [
  "var(--blue-400)",
  "var(--green-400)",
  "var(--teal-400)",
  "var(--moss-400)",
  "var(--beige-400)",
  "var(--yellow-400)",
  "var(--yellow-600)",
  "var(--magenta-400)",
  "var(--red-400)",
  "var(--red-600)",
  "var(--purple-400)",
] as const;

export const SPENDING_CATEGORIES = [
  "Entertainment",
  "Everyday",
  "Groceries",
  "Health",
  "Housing",
  "Presents & Hobbies",
  "Restaurant",
  "Transport",
  "Other",
] as const;

/**
 * When a spending category counts as drifting in a month (Insights' category trends): more
 * than `percent` above its own average over the 12 months before, and at least `minimum`
 * (in the home currency) over it, so small categories don't flag on every coffee. The
 * average needs `minMonths` months of spending before it counts.
 */
export const DRIFT_THRESHOLDS = { percent: 0.25, minimum: 500, minMonths: 3 } as const;

/** The home-bias threshold until the user sets their own: 30% of investable equity. */
export const HOME_BIAS_DEFAULT = 0.3;

/**
 * Insights' FI assumptions until the user sets their own: the 4% withdrawal rate, and a 5%
 * real (after inflation) yearly return. The projection stops after `maxYears`.
 */
export const FI_DEFAULTS = { withdrawalRate: 0.04, realReturn: 0.05, maxYears: 50 } as const;

/** Each currency's colour in Insights' currency exposure. */
export const CURRENCY_COLORS: Record<(typeof CURRENCIES)[number], string> = {
  SEK: "var(--blue-400)",
  NZD: "var(--teal-400)",
  EUR: "var(--yellow-400)",
  USD: "var(--green-400)",
  GBP: "var(--magenta-400)",
  JPY: "var(--purple-400)",
  AUD: "var(--beige-400)",
  CAD: "var(--red-400)",
};

/** Each asset class's colour in the Portfolio tab's allocation; untagged value is grey. */
export const ASSET_CLASS_COLORS: Record<AssetClass, string> = {
  equity: "var(--blue-400)",
  bonds: "var(--teal-400)",
  cash: "var(--green-400)",
  realEstate: "var(--moss-400)",
  commodities: "var(--yellow-400)",
  crypto: "var(--magenta-400)",
  private: "var(--purple-400)",
};

/** Each region's colour in the Portfolio tab's allocation; untagged value is grey. */
export const REGION_COLORS: Record<Region, string> = {
  oceania: "var(--teal-400)",
  nordics: "var(--blue-400)",
  europeExNordics: "var(--yellow-400)",
  northAmerica: "var(--green-400)",
  asiaPacific: "var(--magenta-400)",
  emerging: "var(--red-400)",
  global: "var(--beige-400)",
};
