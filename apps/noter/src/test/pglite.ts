import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import * as schema from "@jf/db";
import { drizzle } from "drizzle-orm/pglite";

const MIGRATIONS = resolve(__dirname, "../../../../packages/db/drizzle");

/**
 * The shared database's migrations, replayed in an in-process Postgres. Two old ones for other
 * apps don't replay from scratch (0016, 0051); Noter's tables do, which is all Noter's tests
 * need. No user rows: the foreign keys to "user" are switched off, the others stay on.
 */
export async function testDb() {
  const client = new PGlite();
  for (const file of readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    const sqlText = readFileSync(resolve(MIGRATIONS, file), "utf8");
    await client.exec(sqlText.replace(/--> statement-breakpoint/g, "")).catch(() => {});
  }
  for (const table of ["folders", "notes", "reminders"]) {
    const { rows } = await client.query<{ conname: string }>(
      `select conname from pg_constraint where conrelid = '${table}'::regclass and contype = 'f' and confrelid = '"user"'::regclass`
    );
    for (const { conname } of rows)
      await client.exec(`alter table ${table} drop constraint "${conname}"`);
  }
  return drizzle(client, { schema });
}

/** A readable UUID: id(7) → 00000000-0000-4000-8000-000000000007. */
export const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
