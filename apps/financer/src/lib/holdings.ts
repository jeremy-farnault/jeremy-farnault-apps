import type { Rates } from "./month-rates";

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
