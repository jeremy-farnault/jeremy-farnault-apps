import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema/index";

// Read path over Neon's HTTP driver: one fetch per query, no WebSocket handshake, so a cold
// function answers faster than through `db`'s pool. Two constraints:
// - No interactive transactions. Writes and anything transactional stay on `db`.
// - One HTTP request per query. Queries started together (`Promise.all`) run in parallel;
//   queries awaited one after another, above all in a loop, each pay a full round-trip.

type DrizzleReadDb = ReturnType<typeof drizzle<typeof schema>>;

let _dbRead: DrizzleReadDb | undefined;

function getDbRead(): DrizzleReadDb {
  if (!_dbRead) {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      throw new Error("DATABASE_URL environment variable is required");
    }
    _dbRead = drizzle(neon(databaseUrl), { schema });
  }
  return _dbRead;
}

// Lazy, like `db` in client.ts: the client is only created on first use, so a build without
// DATABASE_URL still works.
export const dbRead = new Proxy({} as DrizzleReadDb, {
  get(_, prop: string | symbol) {
    return getDbRead()[prop as keyof DrizzleReadDb];
  },
});
