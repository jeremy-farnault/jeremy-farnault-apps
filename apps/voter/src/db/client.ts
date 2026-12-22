import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import ws from "ws";
import * as schema from "./schema";

neonConfig.webSocketConstructor = ws;

type VoterNeonDb = ReturnType<typeof drizzle<typeof schema>>;

let _db: VoterNeonDb | undefined;

/**
 * Voter's own database (VOTER_DATABASE_URL). DATABASE_URL stays the shared one, read only by
 * @jf/auth for sessions until Voter gets its own auth at launch.
 */
function getDb(): VoterNeonDb {
  if (!_db) {
    const databaseUrl = process.env.VOTER_DATABASE_URL;
    if (!databaseUrl) {
      throw new Error("VOTER_DATABASE_URL environment variable is required");
    }
    _db = drizzle(new Pool({ connectionString: databaseUrl }), { schema });
  }
  return _db;
}

// Lazy, like @jf/db: the connection opens on first use, not at build time.
export const voterDb = new Proxy({} as VoterNeonDb, {
  get(_, prop: string | symbol) {
    return getDb()[prop as keyof VoterNeonDb];
  },
});
