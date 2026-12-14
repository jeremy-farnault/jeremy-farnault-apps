/**
 * Drift is how far a person has slipped: the time since their most recent touch.
 *
 * It is a pure function of touch history, computed at render time — there is no stored
 * status column, no cadence target, and no background job. A person who has never been
 * touched is maximally drifted, so newly-added people surface rather than hide.
 */

import { dayOf, daysBetween } from "@jf/ui/dates";

/** Sentinel drift for a person with no touches at all. */
export const MAX_DRIFT_DAYS = Number.POSITIVE_INFINITY;

/**
 * Whole calendar days between the last touch and now, or `MAX_DRIFT_DAYS` when the
 * person has never been touched. Days are the user's: in `timeZone` when given (the
 * zone the server and the browser both render in), the runtime's own otherwise. Never
 * negative: a touch stamped later today reads as 0.
 */
export function driftDays(lastTouchAt: Date | null, now: Date, timeZone?: string): number {
  if (!lastTouchAt) return MAX_DRIFT_DAYS;
  return Math.max(0, daysBetween(dayOf(lastTouchAt, timeZone), dayOf(now, timeZone)));
}

/**
 * Human "time ago" label for a past date, counted in calendar days — e.g. "3 weeks ago".
 * Shared by drift and by the critical flag's age.
 */
export function formatAgo(date: Date, now: Date, timeZone?: string): string {
  const days = driftDays(date, now, timeZone);

  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;

  if (days < 30) {
    const weeks = Math.floor(days / 7);
    return weeks === 1 ? "1 week ago" : `${weeks} weeks ago`;
  }

  if (days < 365) {
    const months = Math.floor(days / 30);
    return months === 1 ? "1 month ago" : `${months} months ago`;
  }

  const years = Math.floor(days / 365);
  return years === 1 ? "1 year ago" : `${years} years ago`;
}

/**
 * Human label for a person's drift. A person who has never been touched reads as
 * maximally drifted rather than blank, so new people surface instead of hiding.
 */
export function formatDrift(lastTouchAt: Date | null, now: Date, timeZone?: string): string {
  if (!lastTouchAt) return "Never in touch";
  return formatAgo(lastTouchAt, now, timeZone);
}

/** The most recent `occurredAt` in a touch list, or null when there are none. */
export function lastTouchAt(touches: { occurredAt: Date }[]): Date | null {
  let latest: Date | null = null;
  for (const touch of touches) {
    if (!latest || touch.occurredAt.getTime() > latest.getTime()) latest = touch.occurredAt;
  }
  return latest;
}

/** Today as `YYYY-MM-DD` — the form `DatePicker` reads and writes. See `driftDays` for the zone. */
export function todayISODate(now: Date, timeZone?: string): string {
  return dayOf(now, timeZone);
}

/**
 * A calendar day picked for a back-dated touch → the instant to stamp it with. Returns
 * null when the day is unparseable or in the future, so the caller falls back to now
 * rather than sending something the server will reject.
 *
 * Anchored at local noon rather than midnight: the hour a past contact happened is
 * genuinely unknown, and midday leaves half a day of slack on either side, so no
 * timezone conversion between here and the database can shift the touch onto a
 * neighbouring date — which would move the person in the orbit by a whole day.
 */
export function backdatedTouchAt(isoDate: string, now: Date): Date | null {
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isInteger(n))) return null;

  const [y, m, d] = parts as [number, number, number];
  const at = new Date(y, m - 1, d, 12, 0, 0, 0);

  // Reject overflow like 2026-02-31, which JS would roll forward into March.
  if (at.getFullYear() !== y || at.getMonth() !== m - 1 || at.getDate() !== d) return null;
  if (at.getTime() > now.getTime()) return null;

  return at;
}
