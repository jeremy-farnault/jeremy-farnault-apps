// Calendar days and months as plain strings ("2026-12-13", "2026-12"). A day is the user's
// local day, never the UTC one: `toISOString().slice(0, 10)` is yesterday between midnight
// and 01:00 in Stockholm. Pure: no React, safe on the server and in tests.

/** The time zone used on the server when the request carries none: the owner's. */
export const DEFAULT_TIME_ZONE = "Europe/Stockholm";

/** The cookie the browser writes with its time zone, so server pages know the user's day. */
export const TIME_ZONE_COOKIE = "jf-tz";

/** A valid IANA time zone name, or the default. */
export function parseTimeZone(value: string | null | undefined): string {
  if (!value) return DEFAULT_TIME_ZONE;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

/**
 * The calendar day `date` falls on, as "YYYY-MM-DD": in `timeZone` when given (on the
 * server), in the runtime's own zone otherwise (in the browser, the user's).
 */
export function dayOf(date: Date, timeZone?: string): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    ...(timeZone ? { timeZone } : {}),
  }).format(date);
}

/** Today, as "YYYY-MM-DD". See `dayOf` for the time zone. */
export function today(timeZone?: string, now: Date = new Date()): string {
  return dayOf(now, timeZone);
}

/** This month, as "YYYY-MM". See `dayOf` for the time zone. */
export function currentMonth(timeZone?: string, now: Date = new Date()): string {
  return today(timeZone, now).slice(0, 7);
}

/** The day `days` after (or before, when negative) a "YYYY-MM-DD" day. */
export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Whole days from one "YYYY-MM-DD" day to another: negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** The month `months` after (or before, when negative) a "YYYY-MM" month. */
export function addMonths(month: string, months: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const date = new Date(Date.UTC(y, m - 1 + months, 1));
  return date.toISOString().slice(0, 7);
}

const MONTH_STYLES = {
  /** "December 2026" */
  long: { month: "long", year: "numeric" },
  /** "Dec 2026" */
  short: { month: "short", year: "numeric" },
  /** "Dec 26" */
  compact: { month: "short", year: "2-digit" },
  /** "Dec" */
  name: { month: "short" },
  /** "December" */
  longName: { month: "long" },
  /** "D" */
  narrow: { month: "narrow" },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

export type MonthStyle = keyof typeof MONTH_STYLES;

/**
 * A "YYYY-MM" month (or any "YYYY-MM-DD" day in it) for display, the same in every time
 * zone: `new Date("2026-12-01")` is midnight UTC, which is still November west of UTC.
 */
export function formatMonth(month: string, style: MonthStyle = "long"): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", {
    ...MONTH_STYLES[style],
    timeZone: "UTC",
  });
}
