import { inArray, sql } from "drizzle-orm";

import { db } from "./client";
import { type Rates, parseRatesResponse, resolveMonthRates } from "./month-rates";
import { exchangeRates, monthExchangeRates } from "./schema/exchange-rates";

export const SUPPORTED_CURRENCIES = [
  "USD",
  "EUR",
  "GBP",
  "SEK",
  "NZD",
  "JPY",
  "CAD",
  "AUD",
] as const;
export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

const MAX_AGE_MS = 24 * 60 * 60 * 1000;

const FETCH_TIMEOUT_MS = 10_000;

/**
 * USD-based rates for every supported currency, as a currency → rate map. Converting
 * `amount` from A to B is `amount * (rates[B] / rates[A])`.
 *
 * Served from the `exchange_rates` cache, which is refilled from open.er-api.com when a
 * currency is missing or the rows are more than a day old. Each refill also saves the rates
 * it fetched as the current month's month rates.
 *
 * A failed or partial refill never stores a made-up rate: currencies the API didn't return
 * keep their cached rate, and when the API fails outright the cached rates are served as
 * they are, however old. Only an empty cache with a failing API throws.
 */
export async function getExchangeRates(): Promise<Record<string, number>> {
  const rows = await db
    .select({
      currency: exchangeRates.currency,
      rate: exchangeRates.rate,
      updatedAt: exchangeRates.updatedAt,
    })
    .from(exchangeRates)
    .where(inArray(exchangeRates.currency, [...SUPPORTED_CURRENCIES]));
  const cached: Rates = Object.fromEntries(rows.map((r) => [r.currency, Number(r.rate)]));

  const stale =
    rows.length < SUPPORTED_CURRENCIES.length ||
    rows.some((r) => Date.now() - r.updatedAt.getTime() > MAX_AGE_MS);
  if (!stale) return cached;

  const fetched = await fetchRates();
  if (!fetched) {
    if (rows.length === 0) throw new Error("No exchange rates: the rates API failed");
    return cached;
  }

  const updatedAt = new Date();
  const fresh = Object.entries(fetched).map(([currency, rate]) => ({
    currency,
    rate: String(rate),
    updatedAt,
  }));
  // An upsert, not delete + insert: two refreshes at once both succeed, and a failure
  // halfway leaves the old rows in place.
  await db
    .insert(exchangeRates)
    .values(fresh)
    .onConflictDoUpdate({
      target: exchangeRates.currency,
      set: { rate: sql`excluded.rate`, updatedAt: sql`excluded.updated_at` },
    });
  await captureMonthRates(fresh);
  return { ...cached, ...fetched };
}

/** The supported currencies' rates from open.er-api.com, or null when the call fails. */
async function fetchRates(): Promise<Rates | null> {
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD", {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) {
      console.error(`Fetching exchange rates failed: HTTP ${res.status}`);
      return null;
    }
    const rates = parseRatesResponse(await res.json(), SUPPORTED_CURRENCIES);
    if (!rates) console.error("Fetching exchange rates failed: unusable response");
    return rates;
  } catch (error) {
    console.error("Fetching exchange rates failed", error);
    return null;
  }
}

/**
 * The rates each of `months` (UTC `YYYY-MM`) converts at, as a month → rates map. The current
 * month gets the live rates from `getExchangeRates`; a past month gets its month rates, with
 * the live rate for any currency it has none for.
 */
export async function getMonthExchangeRates(months: string[]): Promise<Record<string, Rates>> {
  const [live, stored] = await Promise.all([
    getExchangeRates(),
    months.length === 0
      ? []
      : db
          .select({
            currency: monthExchangeRates.currency,
            month: monthExchangeRates.month,
            rate: monthExchangeRates.rate,
          })
          .from(monthExchangeRates)
          .where(inArray(monthExchangeRates.month, months)),
  ]);
  return resolveMonthRates({
    live,
    stored: stored.map((r) => ({ ...r, rate: Number(r.rate) })),
    months,
    currentMonth: currentUtcMonth(),
  });
}

function currentUtcMonth(): string {
  return new Date().toISOString().slice(0, 7);
}

/**
 * Saves freshly fetched rates as the current UTC month's month rates. The last refresh of a
 * month wins; once the month is over nothing writes to its rows again. A failure is logged
 * and swallowed: the live rates must still reach the caller (Scanner's daily check among them).
 */
async function captureMonthRates(
  fresh: { currency: string; rate: string; updatedAt: Date }[]
): Promise<void> {
  const month = currentUtcMonth();
  try {
    await db
      .insert(monthExchangeRates)
      .values(fresh.map((r) => ({ ...r, month })))
      .onConflictDoUpdate({
        target: [monthExchangeRates.currency, monthExchangeRates.month],
        set: { rate: sql`excluded.rate`, updatedAt: sql`excluded.updated_at` },
      });
  } catch (error) {
    console.error(`Saving the month rates for ${month} failed`, error);
  }
}
