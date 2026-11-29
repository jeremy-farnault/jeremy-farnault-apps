import { desc, eq, sql } from "drizzle-orm";

import { db } from "./client";
import {
  type CpiRow,
  type EurostatJson,
  OECD_HEADERS,
  eurostatUrl,
  oecdUrl,
  parseEurostat,
  parseOecdCsv,
} from "./cpi";
import { monthCpi } from "./schema/cpi";

/** Price indices are published monthly, a few weeks late: a weekly refresh keeps up. */
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
/** A refresh re-reads this many months back, so revised values replace earlier ones. */
const REFRESH_MONTHS = 24;

/**
 * Every source's rows from `sinceMonth` on. A source that fails is logged and left out, so one
 * being down never blocks the other's currencies.
 */
export async function fetchCpiRows(sinceMonth: string): Promise<CpiRow[]> {
  const [eurostat, oecd] = await Promise.allSettled([
    fetch(eurostatUrl(sinceMonth)).then(async (res) => {
      if (!res.ok) throw new Error(`Eurostat ${res.status}`);
      return parseEurostat((await res.json()) as EurostatJson);
    }),
    fetch(oecdUrl(sinceMonth), { headers: OECD_HEADERS }).then(async (res) => {
      if (!res.ok) throw new Error(`OECD ${res.status}`);
      return parseOecdCsv(await res.text());
    }),
  ]);
  const rows: CpiRow[] = [];
  for (const result of [eurostat, oecd]) {
    if (result.status === "fulfilled") rows.push(...result.value);
    else console.error("Fetching price indices failed", result.reason);
  }
  return rows;
}

export async function upsertCpiRows(rows: CpiRow[]): Promise<void> {
  if (rows.length === 0) return;
  await db
    .insert(monthCpi)
    .values(rows.map((r) => ({ ...r, value: r.value.toFixed(4), updatedAt: new Date() })))
    .onConflictDoUpdate({
      target: [monthCpi.currency, monthCpi.month],
      set: { value: sql`excluded.value`, updatedAt: sql`excluded.updated_at` },
    });
}

/**
 * Re-reads the last two years of every series when nothing was written for a week, so the
 * table follows each month's release. A failure is logged and swallowed: the charts read
 * whatever is stored.
 */
export async function refreshCpiIfStale(now = new Date()): Promise<void> {
  try {
    const [latest] = await db
      .select({ updatedAt: monthCpi.updatedAt })
      .from(monthCpi)
      .orderBy(desc(monthCpi.updatedAt))
      .limit(1);
    if (latest && now.getTime() - latest.updatedAt.getTime() < MAX_AGE_MS) return;
    const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - REFRESH_MONTHS, 1))
      .toISOString()
      .slice(0, 7);
    await upsertCpiRows(await fetchCpiRows(since));
  } catch (error) {
    console.error("Refreshing the price indices failed", error);
  }
}

/** A currency's price index, as a month → value map. */
export async function getMonthCpi(currency: string): Promise<Record<string, number>> {
  const rows = await db
    .select({ month: monthCpi.month, value: monthCpi.value })
    .from(monthCpi)
    .where(eq(monthCpi.currency, currency));
  return Object.fromEntries(rows.map((r) => [r.month, Number(r.value)]));
}
