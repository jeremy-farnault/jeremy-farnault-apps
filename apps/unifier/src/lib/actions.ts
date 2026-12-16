"use server";

import { requireAppAccess } from "@jf/auth";
import { ActionError, action } from "@jf/auth/action";
import {
  db,
  unifierArcs,
  unifierPersons,
  unifierSetAsideValues,
  unifierSlotValues,
  unifierSlots,
  unifierTouches,
  withTransaction,
} from "@jf/db";
import {
  type UploadRequest,
  assertOwnKey,
  deleteObjects,
  deleteReplaced,
  presignImageUpload,
  publicUrl,
} from "@jf/storage";
import { keyAfter } from "@jf/ui/ordering";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import {
  type ArcRow,
  type PersonRow,
  type PersonSearchRow,
  type SlotRow,
  type TouchRow,
  searchPeople,
} from "./queries";
import { pickSetAside, planRebase } from "./rebase";

// Refuses signed-out users and users below Unifier's gate (it stores photos).
const getUserId = () => requireAppAccess("unifier");

type Tx = Parameters<Parameters<typeof withTransaction>[0]>[0];

/**
 * After a change: the pages update their own state optimistically, but the router keeps the
 * server render of each page, so Back would show it stale. Every mutation drops it.
 */
const refresh = () => revalidatePath("/", "layout");

/** The person columns every mutation returns, so the client's row never loses a field. */
const personReturning = {
  id: unifierPersons.id,
  arcId: unifierPersons.arcId,
  name: unifierPersons.name,
  avatarKey: unifierPersons.avatarKey,
  color: unifierPersons.color,
  note: unifierPersons.note,
  important: unifierPersons.important,
  flaggedAt: unifierPersons.flaggedAt,
};

/** Resolves the stored avatar key into the URL the client renders. */
function toPersonRow(row: Omit<PersonRow, "avatarUrl">): PersonRow {
  return { ...row, avatarUrl: row.avatarKey ? publicUrl(row.avatarKey) : null };
}

/** Creates an arc at the end of the user's current arc order. */
export const createArcAction = action(async function createArcAction(input: {
  name: string;
  color?: string | null;
}): Promise<ArcRow> {
  const name = input.name.trim();
  if (!name) throw new ActionError("Name is required");

  const userId = await getUserId();

  // Append after the user's current last arc.
  const last = await db
    .select({ position: unifierArcs.position })
    .from(unifierArcs)
    .where(eq(unifierArcs.userId, userId))
    .orderBy(desc(unifierArcs.position))
    .limit(1);
  const position = keyAfter(last[0]?.position ?? null);

  const inserted = await db
    .insert(unifierArcs)
    .values({ userId, name, color: input.color ?? null, position })
    .returning({
      id: unifierArcs.id,
      name: unifierArcs.name,
      color: unifierArcs.color,
      position: unifierArcs.position,
    });

  const arc = inserted[0];
  if (!arc) throw new ActionError("Failed to create arc");
  refresh();
  return arc;
});

/**
 * Adds a person to an arc by name. A person always belongs to exactly one arc, so
 * `arcId` is required and is re-verified against the session user before insert.
 */
export const createPersonAction = action(async function createPersonAction(input: {
  arcId: string;
  name: string;
  color?: string | null;
  avatarKey?: string | null;
}): Promise<PersonRow> {
  const name = input.name.trim();
  if (!name) throw new ActionError("Name is required");

  const userId = await getUserId();
  assertOwnKey("unifier", userId, input.avatarKey ?? null);

  // Verify the arc belongs to the user before attaching anyone to it.
  const arcs = await db
    .select({ id: unifierArcs.id })
    .from(unifierArcs)
    .where(and(eq(unifierArcs.id, input.arcId), eq(unifierArcs.userId, userId)))
    .limit(1);
  if (!arcs[0]) throw new ActionError("Arc not found");

  const inserted = await db
    .insert(unifierPersons)
    .values({
      userId,
      arcId: input.arcId,
      name,
      color: input.color ?? null,
      avatarKey: input.avatarKey ?? null,
    })
    .returning(personReturning);

  const person = inserted[0];
  if (!person) throw new ActionError("Failed to create person");
  refresh();
  return toPersonRow(person);
});

/** Updates an arc's name and palette colour. */
export const updateArcAction = action(async function updateArcAction(input: {
  arcId: string;
  name: string;
  color: string | null;
}): Promise<void> {
  const name = input.name.trim();
  if (!name) throw new ActionError("Name is required");

  const userId = await getUserId();
  await db
    .update(unifierArcs)
    .set({ name, color: input.color, updatedAt: new Date() })
    .where(and(eq(unifierArcs.id, input.arcId), eq(unifierArcs.userId, userId)));
  refresh();
});

/** Reorders an arc. The client computes the fractional key; only this row is written. */
export const moveArcAction = action(async function moveArcAction(input: {
  arcId: string;
  position: string;
}): Promise<void> {
  const userId = await getUserId();
  await db
    .update(unifierArcs)
    .set({ position: input.position, updatedAt: new Date() })
    .where(and(eq(unifierArcs.id, input.arcId), eq(unifierArcs.userId, userId)));
  refresh();
});

/**
 * Re-bases a person's slot values from their current arc onto `targetArcId`'s template,
 * following `planRebase`: matching values move across, the rest are set aside with their
 * label and old arc's name, and set-aside values matching a free destination slot return.
 */
async function rebaseSlotValues(
  tx: Tx,
  userId: string,
  personId: string,
  targetArcId: string
): Promise<void> {
  const [current, setAside, targetSlots, sourceArcs] = await Promise.all([
    tx
      .select({
        valueId: unifierSlotValues.id,
        label: unifierSlots.label,
        value: unifierSlotValues.value,
      })
      .from(unifierSlotValues)
      .innerJoin(unifierSlots, eq(unifierSlotValues.slotId, unifierSlots.id))
      .where(and(eq(unifierSlotValues.personId, personId), eq(unifierSlotValues.userId, userId))),
    tx
      .select({
        id: unifierSetAsideValues.id,
        label: unifierSetAsideValues.label,
        value: unifierSetAsideValues.value,
        createdAt: unifierSetAsideValues.createdAt,
      })
      .from(unifierSetAsideValues)
      .where(
        and(eq(unifierSetAsideValues.personId, personId), eq(unifierSetAsideValues.userId, userId))
      ),
    tx
      .select({ id: unifierSlots.id, label: unifierSlots.label })
      .from(unifierSlots)
      .where(and(eq(unifierSlots.arcId, targetArcId), eq(unifierSlots.userId, userId)))
      .orderBy(asc(unifierSlots.position), asc(unifierSlots.id)),
    tx
      .select({ name: unifierArcs.name })
      .from(unifierPersons)
      .innerJoin(unifierArcs, eq(unifierPersons.arcId, unifierArcs.id))
      .where(and(eq(unifierPersons.id, personId), eq(unifierPersons.userId, userId)))
      .limit(1),
  ]);

  const plan = planRebase(current, setAside, targetSlots);

  if (plan.setAside.length > 0) {
    const fromArcName = sourceArcs[0]?.name ?? "";
    const byId = new Map(current.map((v) => [v.valueId, v]));
    await tx.insert(unifierSetAsideValues).values(
      plan.setAside.map((valueId) => {
        const v = byId.get(valueId);
        return { userId, personId, label: v?.label ?? "", value: v?.value ?? "", fromArcName };
      })
    );
  }

  const leaving = [...plan.setAside, ...plan.drop];
  if (leaving.length > 0) {
    await tx
      .delete(unifierSlotValues)
      .where(and(inArray(unifierSlotValues.id, leaving), eq(unifierSlotValues.userId, userId)));
  }

  for (const { valueId, slotId } of plan.repoint) {
    await tx
      .update(unifierSlotValues)
      .set({ slotId })
      .where(and(eq(unifierSlotValues.id, valueId), eq(unifierSlotValues.userId, userId)));
  }

  const asideById = new Map(setAside.map((v) => [v.id, v]));
  for (const { setAsideId, slotId } of plan.restore) {
    await restoreSetAside(tx, userId, personId, setAsideId, slotId, asideById.get(setAsideId));
  }
}

/** Turns one set-aside value back into a slot value. */
async function restoreSetAside(
  tx: Tx,
  userId: string,
  personId: string,
  setAsideId: string,
  slotId: string,
  setAside: { value: string } | undefined
): Promise<void> {
  if (!setAside) return;
  await tx.insert(unifierSlotValues).values({ userId, personId, slotId, value: setAside.value });
  await tx
    .delete(unifierSetAsideValues)
    .where(and(eq(unifierSetAsideValues.id, setAsideId), eq(unifierSetAsideValues.userId, userId)));
}

/**
 * After a slot is added or renamed: every person in its arc with no value for it gets
 * back their newest set-aside value with that label, if they have one.
 */
async function restoreIntoSlot(
  tx: Tx,
  userId: string,
  slot: { id: string; arcId: string; label: string }
): Promise<void> {
  const [setAside, filled] = await Promise.all([
    tx
      .select({
        id: unifierSetAsideValues.id,
        personId: unifierSetAsideValues.personId,
        label: unifierSetAsideValues.label,
        value: unifierSetAsideValues.value,
        createdAt: unifierSetAsideValues.createdAt,
      })
      .from(unifierSetAsideValues)
      .innerJoin(unifierPersons, eq(unifierSetAsideValues.personId, unifierPersons.id))
      .where(and(eq(unifierPersons.arcId, slot.arcId), eq(unifierSetAsideValues.userId, userId))),
    tx
      .select({ personId: unifierSlotValues.personId })
      .from(unifierSlotValues)
      .where(and(eq(unifierSlotValues.slotId, slot.id), eq(unifierSlotValues.userId, userId))),
  ]);
  const hasValue = new Set(filled.map((r) => r.personId));

  const byPerson = new Map<string, typeof setAside>();
  for (const row of setAside) {
    if (hasValue.has(row.personId)) continue;
    byPerson.set(row.personId, [...(byPerson.get(row.personId) ?? []), row]);
  }
  for (const [personId, rows] of byPerson) {
    const match = pickSetAside(rows, slot.label);
    if (match) await restoreSetAside(tx, userId, personId, match.id, slot.id, match);
  }
}

/** Presigns a single avatar upload; the browser PUTs the file straight to S3. */
export const generatePresignedUploadUrlAction = action(
  async function generatePresignedUploadUrlAction(
    request: UploadRequest
  ): Promise<{ key: string; url: string }> {
    return presignImageUpload("unifier", await getUserId(), request);
  }
);

/**
 * Updates a person's name, arc, bubble colour and avatar in one write — the person
 * form modal edits them together, so splitting this into four actions would mean four
 * round-trips for one save.
 *
 * A changed arc re-bases slot values onto the destination template, exactly as
 * `movePersonAction` does. A replaced or removed avatar deletes the old S3 object:
 * nothing else ever references it, so leaving it behind is pure litter.
 */
export const updatePersonAction = action(async function updatePersonAction(input: {
  personId: string;
  name: string;
  arcId: string;
  color: string | null;
  avatarKey: string | null;
}): Promise<PersonRow> {
  const name = input.name.trim();
  if (!name) throw new ActionError("Name is required");

  const userId = await getUserId();
  assertOwnKey("unifier", userId, input.avatarKey);

  const persons = await db
    .select({
      id: unifierPersons.id,
      arcId: unifierPersons.arcId,
      avatarKey: unifierPersons.avatarKey,
    })
    .from(unifierPersons)
    .where(and(eq(unifierPersons.id, input.personId), eq(unifierPersons.userId, userId)))
    .limit(1);
  const current = persons[0];
  if (!current) throw new ActionError("Person not found");

  const arcs = await db
    .select({ id: unifierArcs.id })
    .from(unifierArcs)
    .where(and(eq(unifierArcs.id, input.arcId), eq(unifierArcs.userId, userId)))
    .limit(1);
  if (!arcs[0]) throw new ActionError("Arc not found");

  // One transaction: a failure never leaves the values re-based onto an arc the person isn't in.
  const row = await withTransaction(async (tx) => {
    if (current.arcId !== input.arcId) {
      await rebaseSlotValues(tx, userId, current.id, input.arcId);
    }
    const updated = await tx
      .update(unifierPersons)
      .set({
        name,
        arcId: input.arcId,
        color: input.color,
        avatarKey: input.avatarKey,
        updatedAt: new Date(),
      })
      .where(and(eq(unifierPersons.id, current.id), eq(unifierPersons.userId, userId)))
      .returning(personReturning);
    if (!updated[0]) throw new ActionError("Failed to update person");
    return updated[0];
  });

  await deleteReplaced("unifier", userId, current.avatarKey, input.avatarKey);
  refresh();

  return toPersonRow(row);
});

/**
 * Deletes a person. Their slot values and touches go with them via the FK cascades;
 * their avatar object is removed here, since nothing cascades into S3.
 */
export const deletePersonAction = action(async function deletePersonAction(input: {
  personId: string;
}): Promise<void> {
  const userId = await getUserId();

  const persons = await db
    .select({ avatarKey: unifierPersons.avatarKey })
    .from(unifierPersons)
    .where(and(eq(unifierPersons.id, input.personId), eq(unifierPersons.userId, userId)))
    .limit(1);
  const person = persons[0];
  if (!person) throw new ActionError("Person not found");

  await db
    .delete(unifierPersons)
    .where(and(eq(unifierPersons.id, input.personId), eq(unifierPersons.userId, userId)));

  await deleteObjects("unifier", userId, [person.avatarKey]);
  refresh();
});

/** Moves a person into another arc, re-basing their slot values onto its template. */
export const movePersonAction = action(async function movePersonAction(input: {
  personId: string;
  targetArcId: string;
}): Promise<PersonRow> {
  const userId = await getUserId();

  const persons = await db
    .select({ id: unifierPersons.id, arcId: unifierPersons.arcId })
    .from(unifierPersons)
    .where(and(eq(unifierPersons.id, input.personId), eq(unifierPersons.userId, userId)))
    .limit(1);
  const person = persons[0];
  if (!person) throw new ActionError("Person not found");

  const arcs = await db
    .select({ id: unifierArcs.id })
    .from(unifierArcs)
    .where(and(eq(unifierArcs.id, input.targetArcId), eq(unifierArcs.userId, userId)))
    .limit(1);
  if (!arcs[0]) throw new ActionError("Arc not found");

  const row = await withTransaction(async (tx) => {
    if (person.arcId !== input.targetArcId) {
      await rebaseSlotValues(tx, userId, person.id, input.targetArcId);
    }
    const updated = await tx
      .update(unifierPersons)
      .set({ arcId: input.targetArcId, updatedAt: new Date() })
      .where(and(eq(unifierPersons.id, person.id), eq(unifierPersons.userId, userId)))
      .returning(personReturning);
    if (!updated[0]) throw new ActionError("Failed to move person");
    return updated[0];
  });
  refresh();
  return toPersonRow(row);
});

type DeleteArcInput =
  | { arcId: string; mode: "delete-people" }
  | { arcId: string; mode: "move-people"; targetArcId: string };

/**
 * Deletes an arc. A non-empty arc must say explicitly what happens to its people —
 * they are either re-homed into another arc or deleted alongside it, never silently
 * destroyed. Deleting the arc cascades to its slots, any remaining people, and their
 * slot values and touches.
 *
 * Unlike Organiser's columns there is no "cannot delete the last one" rule: zero arcs
 * is a valid state that returns the user to the first-run empty state.
 */
export const deleteArcAction = action(async function deleteArcAction(
  input: DeleteArcInput
): Promise<{ movedPersons: PersonRow[] }> {
  const userId = await getUserId();

  const source = await db
    .select({ id: unifierArcs.id })
    .from(unifierArcs)
    .where(and(eq(unifierArcs.id, input.arcId), eq(unifierArcs.userId, userId)))
    .limit(1);
  if (!source[0]) throw new ActionError("Arc not found");

  const movedPersons: PersonRow[] = [];
  // The people deleted with the arc: their avatars go too, since nothing cascades into S3.
  let droppedAvatars: (string | null)[] = [];

  if (input.mode === "delete-people") {
    const people = await db
      .select({ avatarKey: unifierPersons.avatarKey })
      .from(unifierPersons)
      .where(and(eq(unifierPersons.arcId, input.arcId), eq(unifierPersons.userId, userId)));
    droppedAvatars = people.map((p) => p.avatarKey);
  } else {
    if (input.targetArcId === input.arcId) {
      throw new ActionError("Target arc must differ from the arc being deleted");
    }
    const target = await db
      .select({ id: unifierArcs.id })
      .from(unifierArcs)
      .where(and(eq(unifierArcs.id, input.targetArcId), eq(unifierArcs.userId, userId)))
      .limit(1);
    if (!target[0]) throw new ActionError("Target arc not found");
  }

  // The moves and the delete together: a failure half-way leaves the arc and its people as
  // they were, never some people moved and the rest deleted with the arc.
  const targetArcId = input.mode === "move-people" ? input.targetArcId : null;
  await withTransaction(async (tx) => {
    if (targetArcId) {
      const people = await tx
        .select({ id: unifierPersons.id })
        .from(unifierPersons)
        .where(and(eq(unifierPersons.arcId, input.arcId), eq(unifierPersons.userId, userId)))
        .orderBy(asc(unifierPersons.name), asc(unifierPersons.id));
      for (const person of people) {
        // A bulk re-home is still a move, so it re-bases like a single move does.
        await rebaseSlotValues(tx, userId, person.id, targetArcId);
        const updated = await tx
          .update(unifierPersons)
          .set({ arcId: targetArcId, updatedAt: new Date() })
          .where(and(eq(unifierPersons.id, person.id), eq(unifierPersons.userId, userId)))
          .returning(personReturning);
        if (updated[0]) movedPersons.push(toPersonRow(updated[0]));
      }
    }
    await tx
      .delete(unifierArcs)
      .where(and(eq(unifierArcs.id, input.arcId), eq(unifierArcs.userId, userId)));
  });
  await deleteObjects("unifier", userId, droppedAvatars);
  refresh();

  return { movedPersons };
});

/** Adds a slot to an arc's template, at the end of its current slot order. */
export const createSlotAction = action(async function createSlotAction(input: {
  arcId: string;
  label: string;
}): Promise<SlotRow> {
  const label = input.label.trim();
  if (!label) throw new ActionError("Label is required");

  const userId = await getUserId();

  const arcs = await db
    .select({ id: unifierArcs.id })
    .from(unifierArcs)
    .where(and(eq(unifierArcs.id, input.arcId), eq(unifierArcs.userId, userId)))
    .limit(1);
  if (!arcs[0]) throw new ActionError("Arc not found");

  const last = await db
    .select({ position: unifierSlots.position })
    .from(unifierSlots)
    .where(and(eq(unifierSlots.arcId, input.arcId), eq(unifierSlots.userId, userId)))
    .orderBy(desc(unifierSlots.position))
    .limit(1);

  // A new slot takes back the set-aside values with its label, in the same transaction.
  const slot = await withTransaction(async (tx) => {
    const inserted = await tx
      .insert(unifierSlots)
      .values({ userId, arcId: input.arcId, label, position: keyAfter(last[0]?.position ?? null) })
      .returning({
        id: unifierSlots.id,
        arcId: unifierSlots.arcId,
        label: unifierSlots.label,
        position: unifierSlots.position,
      });
    const created = inserted[0];
    if (!created) throw new ActionError("Failed to create slot");
    await restoreIntoSlot(tx, userId, created);
    return created;
  });
  refresh();
  return slot;
});

/** Renames a slot. The change is inherited by every person in the arc. */
export const updateSlotAction = action(async function updateSlotAction(input: {
  slotId: string;
  label: string;
}): Promise<void> {
  const label = input.label.trim();
  if (!label) throw new ActionError("Label is required");

  const userId = await getUserId();
  // A renamed slot takes back the set-aside values with its new label.
  await withTransaction(async (tx) => {
    const updated = await tx
      .update(unifierSlots)
      .set({ label, updatedAt: new Date() })
      .where(and(eq(unifierSlots.id, input.slotId), eq(unifierSlots.userId, userId)))
      .returning({ id: unifierSlots.id, arcId: unifierSlots.arcId, label: unifierSlots.label });
    if (updated[0]) await restoreIntoSlot(tx, userId, updated[0]);
  });
  refresh();
});

/** Deletes a set-aside value the user no longer wants. The only way one is ever lost. */
export const discardSetAsideValueAction = action(async function discardSetAsideValueAction(input: {
  setAsideId: string;
}): Promise<void> {
  const userId = await getUserId();
  await db
    .delete(unifierSetAsideValues)
    .where(
      and(eq(unifierSetAsideValues.id, input.setAsideId), eq(unifierSetAsideValues.userId, userId))
    );
  refresh();
});

/** Reorders a slot within its arc. The client computes the fractional key. */
export const moveSlotAction = action(async function moveSlotAction(input: {
  slotId: string;
  position: string;
}): Promise<void> {
  const userId = await getUserId();
  await db
    .update(unifierSlots)
    .set({ position: input.position, updatedAt: new Date() })
    .where(and(eq(unifierSlots.id, input.slotId), eq(unifierSlots.userId, userId)));
  refresh();
});

/**
 * Removes a slot from an arc's template. Every person's value for it goes with it,
 * via the FK cascade on `unifier_slot_values.slot_id`.
 */
export const deleteSlotAction = action(async function deleteSlotAction(input: {
  slotId: string;
}): Promise<void> {
  const userId = await getUserId();
  await db
    .delete(unifierSlots)
    .where(and(eq(unifierSlots.id, input.slotId), eq(unifierSlots.userId, userId)));
  refresh();
});

/**
 * Sets one person's value for one slot. Blanking a value removes the row rather than
 * storing an empty string, so an unfilled slot is always the absence of a row.
 *
 * The slot must belong to the person's own arc — people only ever carry their arc's
 * template, never a slot borrowed from elsewhere.
 */
export const setSlotValueAction = action(async function setSlotValueAction(input: {
  personId: string;
  slotId: string;
  value: string;
}): Promise<void> {
  const userId = await getUserId();

  const persons = await db
    .select({ arcId: unifierPersons.arcId })
    .from(unifierPersons)
    .where(and(eq(unifierPersons.id, input.personId), eq(unifierPersons.userId, userId)))
    .limit(1);
  const person = persons[0];
  if (!person) throw new ActionError("Person not found");

  const slots = await db
    .select({ id: unifierSlots.id })
    .from(unifierSlots)
    .where(
      and(
        eq(unifierSlots.id, input.slotId),
        eq(unifierSlots.userId, userId),
        eq(unifierSlots.arcId, person.arcId)
      )
    )
    .limit(1);
  if (!slots[0]) throw new ActionError("Slot not found");

  const value = input.value.trim();

  if (!value) {
    await db
      .delete(unifierSlotValues)
      .where(
        and(
          eq(unifierSlotValues.personId, input.personId),
          eq(unifierSlotValues.slotId, input.slotId),
          eq(unifierSlotValues.userId, userId)
        )
      );
    refresh();
    return;
  }

  await db
    .insert(unifierSlotValues)
    .values({ userId, personId: input.personId, slotId: input.slotId, value })
    .onConflictDoUpdate({
      target: [unifierSlotValues.personId, unifierSlotValues.slotId],
      set: { value },
    });
  refresh();
});

/**
 * Saves a person's free-text note — the standing overflow for anything the arc's slots
 * don't capture. Blanking it stores null rather than an empty string.
 */
export const updatePersonNoteAction = action(async function updatePersonNoteAction(input: {
  personId: string;
  note: string;
}): Promise<void> {
  const userId = await getUserId();
  const note = input.note.trim();
  await db
    .update(unifierPersons)
    .set({ note: note === "" ? null : note, updatedAt: new Date() })
    .where(and(eq(unifierPersons.id, input.personId), eq(unifierPersons.userId, userId)));
  refresh();
});

/**
 * Logs a contact with a person. The note is optional — a bare touch is the one-tap case,
 * and it is the only thing that reduces drift.
 *
 * `occurredAt` is optional and back-dates the touch: contact is often logged days after
 * it happened, and a person's whole position in the orbit is derived from when their
 * last touch *happened*, not when it was typed in. Omitting it stamps now, which is what
 * the one-tap path on the main page does.
 *
 * Future dates are rejected rather than clamped: drift floors at zero, so a touch dated
 * next week would read as "Today" and silently hide how long the real drift has been.
 *
 * Deliberately does not write any status field: drift is derived from touch history at
 * render time, so there is nothing here to keep in sync.
 */
export const logTouchAction = action(async function logTouchAction(input: {
  personId: string;
  note?: string;
  occurredAt?: Date;
}): Promise<TouchRow> {
  const userId = await getUserId();

  const persons = await db
    .select({ id: unifierPersons.id })
    .from(unifierPersons)
    .where(and(eq(unifierPersons.id, input.personId), eq(unifierPersons.userId, userId)))
    .limit(1);
  if (!persons[0]) throw new ActionError("Person not found");

  const note = input.note?.trim();

  const occurredAt = input.occurredAt;
  if (occurredAt !== undefined) {
    if (!(occurredAt instanceof Date) || Number.isNaN(occurredAt.getTime())) {
      throw new ActionError("Invalid date");
    }
    // A day of slack, so a clock skewed against the server can still log "today".
    if (occurredAt.getTime() > Date.now() + 86_400_000) {
      throw new ActionError("A touch can't be dated in the future");
    }
  }

  const inserted = await db
    .insert(unifierTouches)
    .values({
      userId,
      personId: input.personId,
      note: note ? note : null,
      ...(occurredAt ? { occurredAt } : {}),
    })
    .returning({
      id: unifierTouches.id,
      note: unifierTouches.note,
      occurredAt: unifierTouches.occurredAt,
    });

  const touch = inserted[0];
  if (!touch) throw new ActionError("Failed to log touch");
  refresh();
  return touch;
});

/**
 * Toggles a person's critical flag — "there's something here I don't want to forget".
 *
 * Turning it on stamps `flaggedAt` so the orbit can grow its ring with the flag's age;
 * turning it off clears both fields, representing genuine resolution. Re-flagging a
 * person who is *already* flagged leaves the original `flaggedAt` intact, so a stray
 * double-toggle can't quietly reset how loud the situation has become.
 *
 * There is no due date, checkbox, or done-state here by design: this is an attention
 * marker, not a task. Anything wanting task semantics belongs in Organiser.
 */
export const setPersonImportantAction = action(async function setPersonImportantAction(input: {
  personId: string;
  important: boolean;
}): Promise<PersonRow> {
  const userId = await getUserId();

  const persons = await db
    .select({ important: unifierPersons.important, flaggedAt: unifierPersons.flaggedAt })
    .from(unifierPersons)
    .where(and(eq(unifierPersons.id, input.personId), eq(unifierPersons.userId, userId)))
    .limit(1);
  const current = persons[0];
  if (!current) throw new ActionError("Person not found");

  const flaggedAt = input.important
    ? current.important && current.flaggedAt
      ? current.flaggedAt
      : new Date()
    : null;

  const updated = await db
    .update(unifierPersons)
    .set({ important: input.important, flaggedAt, updatedAt: new Date() })
    .where(and(eq(unifierPersons.id, input.personId), eq(unifierPersons.userId, userId)))
    .returning(personReturning);

  const row = updated[0];
  if (!row) throw new ActionError("Failed to update flag");
  refresh();
  return toPersonRow(row);
});

/** Name search backing the jump-to-person control, scoped to the session user. */
export const searchPeopleAction = action(async function searchPeopleAction(
  query: string
): Promise<PersonSearchRow[]> {
  const userId = await getUserId();
  return searchPeople(userId, query);
});
