"use server";

import { auth } from "@jf/auth";
import { ActionError, action } from "@jf/auth/action";
import { db, gainerExercises, gainerSessionExercises, gainerSessions, gainerSets } from "@jf/db";
import { and, count, eq, isNull, max, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

async function getAuthUserId(): Promise<string> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) throw new ActionError("Unauthorized");
  return session.user.id;
}

/**
 * Throws unless `sessionId` is one of the user's workouts and still open: the id comes from
 * the browser, so it can't be trusted to be theirs.
 */
async function assertOpenSession(sessionId: string, userId: string): Promise<void> {
  const [row] = await db
    .select({ id: gainerSessions.id })
    .from(gainerSessions)
    .where(
      and(
        eq(gainerSessions.id, sessionId),
        eq(gainerSessions.userId, userId),
        isNull(gainerSessions.finishedAt)
      )
    )
    .limit(1);
  if (!row) throw new ActionError("Workout not found or already finished");
}

/** Throws unless `sessionExerciseId` belongs to one of the user's open workouts. */
async function assertOpenSessionExercise(sessionExerciseId: string, userId: string): Promise<void> {
  const [row] = await db
    .select({ id: gainerSessionExercises.id })
    .from(gainerSessionExercises)
    .innerJoin(gainerSessions, eq(gainerSessionExercises.sessionId, gainerSessions.id))
    .where(
      and(
        eq(gainerSessionExercises.id, sessionExerciseId),
        eq(gainerSessions.userId, userId),
        isNull(gainerSessions.finishedAt)
      )
    )
    .limit(1);
  if (!row) throw new ActionError("Workout not found or already finished");
}

export const startSession = action(async function startSession(): Promise<void> {
  const userId = await getAuthUserId();
  const name = new Date().toLocaleDateString("en-GB", { dateStyle: "long" });
  await db.insert(gainerSessions).values({ userId, name });
  revalidatePath("/", "layout");
});

export const finishSession = action(async function finishSession(sessionId: string): Promise<void> {
  const userId = await getAuthUserId();
  await db
    .update(gainerSessions)
    .set({ finishedAt: new Date() })
    .where(and(eq(gainerSessions.id, sessionId), eq(gainerSessions.userId, userId)));
  revalidatePath("/", "layout");
});

export const addExerciseToSession = action(async function addExerciseToSession(
  sessionId: string,
  exerciseName: string,
  exerciseType: "standard" | "pdc" | "duration" | "cardio" = "standard"
): Promise<void> {
  const userId = await getAuthUserId();

  const trimmedName = exerciseName.trim();
  if (!trimmedName) throw new ActionError("Exercise name is required");
  await assertOpenSession(sessionId, userId);

  // Prefer the user's own exercise; fall back to predefined (userId IS NULL)
  const userOwned = await db
    .select()
    .from(gainerExercises)
    .where(
      and(
        sql`lower(${gainerExercises.name}) = lower(${trimmedName})`,
        eq(gainerExercises.userId, userId)
      )
    )
    .limit(1);

  const existing =
    userOwned[0] ??
    (await db
      .select()
      .from(gainerExercises)
      .where(
        and(
          sql`lower(${gainerExercises.name}) = lower(${trimmedName})`,
          isNull(gainerExercises.userId)
        )
      )
      .limit(1)
      .then((r) => r[0]));

  let exerciseId: string;
  if (existing && !(exerciseType && existing.userId === null && existing.type !== exerciseType)) {
    exerciseId = existing.id;
  } else {
    const created = await db
      .insert(gainerExercises)
      .values({ name: trimmedName, isCustom: true, userId, type: exerciseType })
      .returning({ id: gainerExercises.id });
    if (!created[0]) throw new ActionError("Failed to create exercise");
    exerciseId = created[0].id;
  }

  const posResult = await db
    .select({ maxPos: max(gainerSessionExercises.position) })
    .from(gainerSessionExercises)
    .where(eq(gainerSessionExercises.sessionId, sessionId));
  const nextPosition = (posResult[0]?.maxPos ?? 0) + 1;

  await db.insert(gainerSessionExercises).values({ sessionId, exerciseId, position: nextPosition });

  revalidatePath("/", "layout");
});

export const logSet = action(async function logSet(
  sessionExerciseId: string,
  data: {
    weight?: string;
    reps?: number;
    durationSeconds?: number;
    distanceMeters?: number;
  }
): Promise<void> {
  const userId = await getAuthUserId();
  await assertOpenSessionExercise(sessionExerciseId, userId);

  const countResult = await db
    .select({ total: count() })
    .from(gainerSets)
    .where(eq(gainerSets.sessionExerciseId, sessionExerciseId));
  const setNumber = (countResult[0]?.total ?? 0) + 1;

  await db.insert(gainerSets).values({
    sessionExerciseId,
    setNumber,
    weight: data.weight ?? null,
    reps: data.reps ?? null,
    durationSeconds: data.durationSeconds ?? null,
    distanceMeters: data.distanceMeters ?? null,
  });

  revalidatePath("/", "layout");
});
