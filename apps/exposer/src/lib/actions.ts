"use server";

import { auth } from "@jf/auth";
import { appAccess } from "@jf/auth/access";
import { action } from "@jf/auth/action";
import { getHandleError, normalizeHandle } from "@jf/auth/handle";
import { db, user } from "@jf/db";
import { and, eq, ne } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  type FeedCursor,
  type FeedFilters,
  type FeedPage,
  getFeedPage,
  getUserByHandle,
} from "./queries";
import { getSessionUser } from "./user";

/**
 * Persist the current user's handle after re-validating server-side, then route them to
 * their page. Returns `{ error }` on any rejection; on success it redirects and never
 * returns normally.
 */
export const setHandle = action(async function setHandle(
  rawHandle: string
): Promise<{ error: string } | undefined> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { error: "You must be signed in." };
  if (appAccess(session, "exposer").status === "locked") {
    return { error: "Exposer needs approval before you can make a portfolio." };
  }

  const handle = normalizeHandle(rawHandle);

  // Format + length + reserved-word rules (mirrors the client-side check).
  const validationError = getHandleError(handle);
  if (validationError) return { error: validationError };

  // Reject a handle already owned by a different user.
  const [taken] = await db
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.handle, handle), ne(user.id, session.user.id)))
    .limit(1);
  if (taken) return { error: "That handle is already taken." };

  try {
    await db.update(user).set({ handle }).where(eq(user.id, session.user.id));
  } catch (err) {
    // Unique-constraint race between the check above and the update.
    if (isUniqueViolation(err)) return { error: "That handle is already taken." };
    throw err;
  }

  redirect(`/${handle}`);
});

/**
 * Load-more for the portfolio feed. Re-resolves the owner and recomputes draft visibility
 * from the session on every call so access control is never client-controlled. Returns an
 * empty page for an unknown handle.
 */
export const fetchFeedPageAction = action(async function fetchFeedPageAction(
  handle: string,
  cursor: FeedCursor | null,
  filters: FeedFilters
): Promise<FeedPage> {
  const owner = await getUserByHandle(handle);
  if (!owner) return { items: [], nextCursor: null };

  const me = await getSessionUser();
  const isOwner = me?.id === owner.id;

  return getFeedPage(owner.id, isOwner, cursor, filters);
});

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "23505"
  );
}
