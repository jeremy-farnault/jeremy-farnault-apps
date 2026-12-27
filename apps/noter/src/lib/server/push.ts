import { db } from "@jf/db";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import {
  type Envelope,
  OP_TYPES,
  type Op,
  type OpResult,
  type OpRowsDto,
  SYNC_PROTOCOL_VERSION,
  toDto,
} from "../sync-protocol";
import { OpError, type OpRows, applyOp } from "./mutations";

// The server side of a push: the device's queued ops, applied in order (Local First ticket 17).

// biome-ignore lint/suspicious/noExplicitAny: any Postgres driver (the app's, PGlite in tests)
type AnyPgDb = PgDatabase<PgQueryResultHKT, any>;

/** More than a long offline stretch needs; past it the device sends the rest next time. */
export const MAX_OPS_PER_PUSH = 500;

/** `userId`: whose changes these are, so another account signed in on the device gets none. */
export type PushBody = { v: number; userId: string; ops: unknown[] };

/** The request body, or why it's refused. */
export function parsePushBody(
  body: unknown
): { userId: string; ops: unknown[] } | { upgradeRequired: true } | { error: string } {
  if (typeof body !== "object" || body === null) return { error: "Invalid body" };
  const { v, userId, ops } = body as Partial<PushBody>;
  if (v !== SYNC_PROTOCOL_VERSION) return { upgradeRequired: true };
  if (typeof userId !== "string" || !userId) return { error: "Invalid userId" };
  if (!Array.isArray(ops)) return { error: "Invalid ops" };
  if (ops.length > MAX_OPS_PER_PUSH) return { error: `At most ${MAX_OPS_PER_PUSH} ops a push` };
  return { userId, ops };
}

function rowsToDto(rows: OpRows): OpRowsDto {
  return {
    ...(rows.folders ? { folders: rows.folders.map(toDto) } : {}),
    ...(rows.notes ? { notes: rows.notes.map(toDto) } : {}),
    ...(rows.reminders ? { reminders: rows.reminders.map(toDto) } : {}),
    ...(rows.deleted ? { deleted: rows.deleted } : {}),
  };
}

/**
 * Whether a failure can never succeed on retry: an `OpError` that says so, or a Postgres error
 * about the data itself (SQLSTATE class 22, data exception, or 23, a constraint), which would
 * otherwise block the device's queue forever. Anything else (a lost connection) is retried.
 */
export function isPermanent(error: unknown): boolean {
  if (error instanceof OpError) return error.permanent;
  for (let e: unknown = error, depth = 0; e && depth < 3; depth++) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === "string" && /^2[23][0-9A-Z]{3}$/.test(code)) return true;
    e = (e as { cause?: unknown }).cause;
  }
  return false;
}

/** An envelope's shape, before its op's values are checked by its handler. */
function envelopeOf(raw: unknown): Envelope | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { opId, clientAt, op } = raw as Partial<Envelope>;
  if (typeof opId !== "string" || !opId || typeof clientAt !== "string") return null;
  if (typeof op !== "object" || op === null) return null;
  if (!(OP_TYPES as readonly string[]).includes((op as Op).type)) return null;
  return { opId, clientAt, op };
}

/**
 * Applies the ops one after another, in the order sent. An op that can never succeed (invalid,
 * not the user's) fails permanently and the next one runs; the first that may succeed later
 * (the database unreachable) stops the push, and every op after it comes back `skipped`, so
 * the device can retry them in order. An `opId` sent twice gets its first result.
 */
export async function pushOps(
  userId: string,
  ops: unknown[],
  t: AnyPgDb = db
): Promise<OpResult[]> {
  const results: OpResult[] = [];
  const seen = new Map<string, OpResult>();
  let stopped = false;

  for (const raw of ops) {
    const envelope = envelopeOf(raw);
    const opId = envelope?.opId ?? String((raw as { opId?: unknown } | null)?.opId ?? "");
    if (stopped) {
      results.push({ opId, status: "skipped" });
      continue;
    }
    if (!envelope) {
      results.push({ opId, status: "failed", permanent: true, error: "Invalid op" });
      continue;
    }
    const earlier = seen.get(opId);
    if (earlier) {
      results.push(earlier);
      continue;
    }
    let result: OpResult;
    try {
      result = { opId, status: "ok", rows: rowsToDto(await applyOp(userId, envelope.op, t)) };
    } catch (error) {
      const permanent = isPermanent(error);
      result = {
        opId,
        status: "failed",
        permanent,
        ...(error instanceof OpError && error.gone ? { gone: true as const } : {}),
        error:
          error instanceof OpError
            ? error.message
            : permanent
              ? "The change was refused"
              : "Couldn't apply the change, try again",
      };
      if (!permanent) {
        console.error("[sync/push] retryable failure", opId, envelope.op.type, error);
        stopped = true;
      }
    }
    seen.set(opId, result);
    results.push(result);
  }
  return results;
}
