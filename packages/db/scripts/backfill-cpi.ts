// One-off historical fill of the price indices (Detailed Charts, ticket 10).
//
// Fills every currency's series from the first Financer entry (spending, income or assets,
// any user) to the latest month published: Eurostat's HICP for SEK and EUR, OECD's CPI for
// USD, GBP, NZD and CAD (see `src/cpi.ts`). Rows already stored are updated with the source's
// current value. After this, Insights keeps the table current on its own (weekly).
//
// Dry run by default; pass --apply to write.
//   DATABASE_URL=… pnpm --filter @jf/db backfill:cpi [--apply]

import { sql } from "drizzle-orm";

import { db } from "../src/client";
import { fetchCpiRows, upsertCpiRows } from "../src/cpi-store";

async function main() {
  const apply = process.argv.includes("--apply");

  const [{ first } = { first: null }] = (
    await db.execute<{ first: string | null }>(sql`
      select min(month) as first from (
        select month from financer_entries
        union all select month from financer_income_entries
        union all select month from financer_asset_entries
      ) m`)
  ).rows;
  if (!first) {
    console.log("No Financer entries: nothing to fill.");
    return;
  }

  // A quarterly series' first quarter can start before the first month: read from January.
  const since = `${first.slice(0, 4)}-01`;
  const rows = await fetchCpiRows(since);
  const byCurrency = new Map<string, string[]>();
  for (const row of rows)
    byCurrency.set(row.currency, [...(byCurrency.get(row.currency) ?? []), row.month]);
  console.log(`Since ${since}:`);
  for (const [currency, months] of byCurrency) {
    months.sort();
    console.log(`  ${currency}: ${months.length} months, ${months[0]} → ${months.at(-1)}`);
  }
  console.log(`Rows to write: ${rows.length}.`);

  if (!apply) {
    console.log("Dry run: nothing written. Re-run with --apply to write.");
    return;
  }
  await upsertCpiRows(rows);
  console.log(`Wrote ${rows.length} rows.`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
