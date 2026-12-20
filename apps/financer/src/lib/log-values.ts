/**
 * Why a typed value can't be saved, or undefined when it can: one rule per kind of entry,
 * shared by the Log modals and the Month Wizard so both refuse the same things.
 */

/** Income: any number (a negative one corrects an earlier entry). */
export function incomeValueError(value: string): string | undefined {
  return !value.trim() || Number.isNaN(Number(value)) ? "Enter a valid number" : undefined;
}

/** An asset or debt value: a number, never below zero (a debt's sign is the kind's). */
export function assetValueError(value: string): string | undefined {
  return !value.trim() || Number.isNaN(Number(value)) || Number(value) < 0
    ? "Enter a valid amount"
    : undefined;
}
