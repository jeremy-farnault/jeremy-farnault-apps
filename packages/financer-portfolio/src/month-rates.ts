/** Exchange rates for one month, keyed by currency, all against the same base. */
export type Rates = Record<string, number>;

/**
 * Converts amounts to the home currency, each at its own month's rates. The month rates come
 * from `getMonthExchangeRates`, which already fills the current month with the live rates.
 *
 * A month without a rate for the amount's currency or the home currency leaves the amount as
 * it is, unconverted, as the overview always has.
 */
export function monthConverter(
  monthRates: Record<string, Rates>,
  homeCurrency: string
): (value: string | number, currency: string, month: string) => number {
  return (value, currency, month) => {
    const amount = Number(value);
    const rates = monthRates[month] ?? {};
    const rateFrom = rates[currency];
    const rateTo = rates[homeCurrency];
    return rateFrom && rateTo ? amount * (rateTo / rateFrom) : amount;
  };
}
