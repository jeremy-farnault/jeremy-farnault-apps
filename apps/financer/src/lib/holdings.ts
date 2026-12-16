import type { Rates } from "@jf/financer-portfolio";

/** One holding's market value for a month, in the holding's own currency. */
export type HoldingValue = { value: string | number; currency: string };

/**
 * An account's value for a month: the sum of its holdings' values, each converted into the
 * account's currency at that month's rates (the current month's are the live rates). A
 * currency without a rate is added unconverted, as Financer converts everywhere. Null when
 * the month has no holding values, so the account has no value that month.
 */
export function accountValue(
  values: HoldingValue[],
  accountCurrency: string,
  rates: Rates
): number | null {
  if (values.length === 0) return null;
  const rateTo = rates[accountCurrency];
  return values.reduce((sum, { value, currency }) => {
    const amount = Number(value);
    const rateFrom = rates[currency];
    return sum + (rateFrom && rateTo ? amount * (rateTo / rateFrom) : amount);
  }, 0);
}

const PENCE = /^(\d+(?:\.\d+)?)(?:p|gbx)$/i;

/**
 * A holding value as typed, read into the amount to save in the holding's currency, or null
 * when it isn't one. London shares are quoted in pence, so a GBP holding also takes a value
 * in pence as the broker shows it ("33020p" or "33 020 GBX" is £330.20). Spaces between
 * digits are ignored, as brokers group thousands with them.
 */
export function parseHoldingValue(input: string, currency: string): string | null {
  const compact = input.replace(/\s+/g, "");
  if (!compact) return null;
  const pence = currency === "GBP" ? PENCE.exec(compact) : null;
  if (pence) return (Math.round(Number(pence[1])) / 100).toFixed(2);
  const amount = Number(compact);
  return Number.isNaN(amount) || amount < 0 ? null : compact;
}

/** The pounds a value typed in pence comes to ("£330.20"), or null when it isn't in pence. */
export function penceInPounds(input: string, currency: string): string | null {
  if (currency !== "GBP" || !PENCE.test(input.replace(/\s+/g, ""))) return null;
  return `£${parseHoldingValue(input, currency)}`;
}
