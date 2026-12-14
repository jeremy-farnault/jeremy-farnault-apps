"use server";

import { requireAppAccess } from "@jf/auth";
import { ActionError, action } from "@jf/auth/action";
import {
  db,
  doserDayOverrides,
  doserDoseLogs,
  doserMedicines,
  doserPillTypes,
  doserSymptomLogEntries,
  doserSymptomLogs,
  doserSymptoms,
  withTransaction,
} from "@jf/db";
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { type MedicineInput, isIsoDate, parseMedicineInput } from "./medicine-input";
import { type Medicine, getMedicineForUser, resolveMedicineDay } from "./queries";

function assertDate(date: string): void {
  if (!isIsoDate(date)) throw new ActionError("Invalid date");
}

// ─── Mutation actions ─────────────────────────────────────────────────────────

export const createMedicineAction = action(async function createMedicineAction(
  raw: MedicineInput
): Promise<Medicine> {
  const input = parseMedicineInput(raw);
  const userId = await requireAppAccess("doser");

  const medicine = await withTransaction(async (tx) => {
    const [medicine] = await tx
      .insert(doserMedicines)
      .values({
        userId,
        name: input.name,
        cycleStartDate: input.cycleStartDate,
        daysOff: input.daysOff,
      })
      .returning();
    if (!medicine) throw new ActionError("Failed to create medicine");

    await tx.insert(doserPillTypes).values(
      input.types.map((type, index) => ({
        medicineId: medicine.id,
        position: index,
        name: type.name,
        color: type.color,
        days: type.days,
      }))
    );

    return medicine;
  });

  revalidatePath("/", "layout");
  return medicine;
});

export const updateMedicineAction = action(async function updateMedicineAction(
  raw: MedicineInput & { id: string }
): Promise<void> {
  const input = { ...parseMedicineInput(raw), id: raw.id };
  const userId = await requireAppAccess("doser");
  const medicine = await getMedicineForUser(input.id, userId);
  if (!medicine) throw new ActionError("Medicine not found");

  await withTransaction(async (tx) => {
    await tx
      .update(doserMedicines)
      .set({
        name: input.name,
        cycleStartDate: input.cycleStartDate,
        daysOff: input.daysOff,
        updatedAt: new Date(),
      })
      .where(and(eq(doserMedicines.id, input.id), eq(doserMedicines.userId, userId)));

    await tx.delete(doserPillTypes).where(eq(doserPillTypes.medicineId, input.id));
    await tx.insert(doserPillTypes).values(
      input.types.map((type, index) => ({
        medicineId: input.id,
        position: index,
        name: type.name,
        color: type.color,
        days: type.days,
      }))
    );
  });

  revalidatePath("/", "layout");
});

/**
 * Sets (not toggles) whether a dose was taken on a given day, since the client already computed
 * the next value for its own optimistic update. No-ops on an off day — mirrors the client-side
 * guard as defense-in-depth (e.g. an override could flip the day between page load and tap).
 */
export const setDoseTakenAction = action(async function setDoseTakenAction(input: {
  medicineId: string;
  date: string;
  taken: boolean;
}): Promise<void> {
  assertDate(input.date);
  const userId = await requireAppAccess("doser");
  const medicine = await getMedicineForUser(input.medicineId, userId);
  if (!medicine) throw new ActionError("Medicine not found");

  const isOn = await resolveMedicineDay(input.medicineId, input.date);
  if (!isOn) return;

  await db
    .insert(doserDoseLogs)
    .values({ medicineId: input.medicineId, date: input.date, taken: input.taken })
    .onConflictDoUpdate({
      target: [doserDoseLogs.medicineId, doserDoseLogs.date],
      set: { taken: input.taken, updatedAt: new Date() },
    });
  revalidatePath("/", "layout");
});

/** Sets a manual on/off override for a specific day, taking precedence over the computed cycle. */
export const setDayOverrideAction = action(async function setDayOverrideAction(input: {
  medicineId: string;
  date: string;
  isOn: boolean;
}): Promise<void> {
  assertDate(input.date);
  const userId = await requireAppAccess("doser");
  const medicine = await getMedicineForUser(input.medicineId, userId);
  if (!medicine) throw new ActionError("Medicine not found");

  await db
    .insert(doserDayOverrides)
    .values({ medicineId: input.medicineId, date: input.date, isOn: input.isOn })
    .onConflictDoUpdate({
      target: [doserDayOverrides.medicineId, doserDayOverrides.date],
      set: { isOn: input.isOn, updatedAt: new Date() },
    });
  revalidatePath("/", "layout");
});

/** Removes a manual override, reverting a day back to its computed cycle value. Idempotent. */
export const clearDayOverrideAction = action(async function clearDayOverrideAction(input: {
  medicineId: string;
  date: string;
}): Promise<void> {
  assertDate(input.date);
  const userId = await requireAppAccess("doser");
  const medicine = await getMedicineForUser(input.medicineId, userId);
  if (!medicine) throw new ActionError("Medicine not found");

  await db
    .delete(doserDayOverrides)
    .where(
      and(
        eq(doserDayOverrides.medicineId, input.medicineId),
        eq(doserDayOverrides.date, input.date)
      )
    );
  revalidatePath("/", "layout");
});

/**
 * Saves the full set of selected symptoms + note for a day in one batch (no per-toggle round
 * trips). Deletes the doserSymptomLogs row entirely when nothing is selected and there's no note
 * (AC #5), otherwise upserts the row and replaces its join-table entries wholesale — simpler than
 * diffing added/removed symptoms individually.
 */
export const setSymptomLogAction = action(async function setSymptomLogAction(input: {
  date: string;
  symptomIds: string[];
  note: string | null;
}): Promise<void> {
  assertDate(input.date);
  const userId = await requireAppAccess("doser");
  const trimmedNote = input.note?.trim() || null;
  const symptomIds = [...new Set(input.symptomIds)];
  if (symptomIds.length > 0) {
    // Built-in symptoms (no owner) or the user's own: never another user's.
    const known = await db
      .select({ id: doserSymptoms.id })
      .from(doserSymptoms)
      .where(
        and(
          inArray(doserSymptoms.id, symptomIds),
          or(isNull(doserSymptoms.userId), eq(doserSymptoms.userId, userId))
        )
      );
    if (known.length !== symptomIds.length) throw new ActionError("Unknown symptom");
  }

  if (symptomIds.length === 0 && !trimmedNote) {
    await db
      .delete(doserSymptomLogs)
      .where(and(eq(doserSymptomLogs.userId, userId), eq(doserSymptomLogs.date, input.date)));
    revalidatePath("/", "layout");
    return;
  }

  const [log] = await db
    .insert(doserSymptomLogs)
    .values({ userId, date: input.date, note: trimmedNote })
    .onConflictDoUpdate({
      target: [doserSymptomLogs.userId, doserSymptomLogs.date],
      set: { note: trimmedNote, updatedAt: new Date() },
    })
    .returning();
  if (!log) throw new ActionError("Failed to save symptom log");

  await db.delete(doserSymptomLogEntries).where(eq(doserSymptomLogEntries.symptomLogId, log.id));
  if (symptomIds.length > 0) {
    await db
      .insert(doserSymptomLogEntries)
      .values(symptomIds.map((symptomId) => ({ symptomLogId: log.id, symptomId })));
  }
  revalidatePath("/", "layout");
});
