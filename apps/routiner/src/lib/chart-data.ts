export type HabitType = "boolean" | "numeric" | "time";

export type ChartPoint = { date: string; value: number | null };

function eachDay(from: string, to: string): string[] {
  const days: string[] = [];
  const cur = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (cur <= end) {
    days.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return days;
}

/** A time log ("HH:MM", a time of day) as minutes after midnight; null when it doesn't parse. */
export function timeToMinutes(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/** Minutes after midnight as "HH:MM". */
export function minutesToTime(minutes: number): string {
  const m = Math.round(minutes);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

function toValue(type: HabitType, value: string): number | null {
  if (type === "boolean") return value === "true" ? 1 : 0;
  if (type === "time") return timeToMinutes(value);
  const n = Number.parseFloat(value);
  return Number.isNaN(n) ? null : n;
}

/**
 * One point per day from `from` to `to`. A day without a log is "not done" (0) for a yes/no
 * habit and a gap (null) for the others, so a missed day never plots as a zero or midnight.
 */
export function prepareChartData(
  logs: { date: string; value: string }[],
  type: HabitType,
  from: string,
  to: string
): ChartPoint[] {
  const byDate = new Map(
    logs.filter((l) => l.date >= from && l.date <= to).map((l) => [l.date, toValue(type, l.value)])
  );
  const missing = type === "boolean" ? 0 : null;
  return eachDay(from, to).map((date) => ({ date, value: byDate.get(date) ?? missing }));
}
