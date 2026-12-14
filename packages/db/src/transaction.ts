import type { NeonDatabase } from "drizzle-orm/neon-serverless";
import { db } from "./client";
import type * as schema from "./schema/index";

type Tx = NeonDatabase<typeof schema>;

/** Runs `fn` in one transaction on the shared pool (the same one `db` uses). */
export async function withTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(fn);
}
