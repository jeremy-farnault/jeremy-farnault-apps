export type RepeatRule = "NONE" | "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";

/**
 * A reminder that's been due for longer than this is stale: the cron moves it on without a
 * push, so a cron outage (or the first run after one) doesn't send a burst of old reminders.
 * GitHub's scheduled workflows can run late, so this leaves them plenty of room.
 */
export const STALE_AFTER_MS = 60 * 60 * 1000;

/** `date` plus `months` months, kept on the same day of the month or its last day (Jan 31 → Feb 28). */
function addMonthsClamped(date: Date, months: number): Date {
  const next = new Date(date);
  const day = next.getUTCDate();
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  next.setUTCDate(Math.min(day, lastDay));
  return next;
}

/** The `n`th occurrence after `scheduledAt` (n ≥ 1). */
function occurrence(scheduledAt: Date, rule: Exclude<RepeatRule, "NONE">, n: number): Date {
  switch (rule) {
    case "DAILY":
      return new Date(scheduledAt.getTime() + n * 24 * 60 * 60 * 1000);
    case "WEEKLY":
      return new Date(scheduledAt.getTime() + n * 7 * 24 * 60 * 60 * 1000);
    case "MONTHLY":
      return addMonthsClamped(scheduledAt, n);
    case "YEARLY":
      return addMonthsClamped(scheduledAt, 12 * n);
  }
}

/**
 * The first occurrence of a repeating reminder strictly after `now`, counted from
 * `scheduledAt`: a reminder that fell behind catches up in one step instead of firing once
 * per cron run until it does. Monthly and yearly ones keep their day of the month, clamped
 * to the month's last day.
 */
export function nextScheduledAt(
  scheduledAt: Date,
  rule: Exclude<RepeatRule, "NONE">,
  now: Date
): Date {
  // Daily and weekly: jump straight there. Months vary in length, so step through them.
  if (rule === "DAILY" || rule === "WEEKLY") {
    const step = (rule === "DAILY" ? 1 : 7) * 24 * 60 * 60 * 1000;
    const behind = now.getTime() - scheduledAt.getTime();
    const n = Math.max(1, Math.floor(behind / step) + 1);
    return occurrence(scheduledAt, rule, n);
  }
  let n = 1;
  let next = occurrence(scheduledAt, rule, n);
  while (next.getTime() <= now.getTime()) {
    n += 1;
    next = occurrence(scheduledAt, rule, n);
  }
  return next;
}

/** Whether a due reminder is too old to push (see `STALE_AFTER_MS`). */
export function isStale(scheduledAt: Date, now: Date): boolean {
  return now.getTime() - scheduledAt.getTime() > STALE_AFTER_MS;
}
