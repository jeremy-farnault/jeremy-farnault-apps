import { useLiveQuery } from "dexie-react-hooks";
import type { Reminder } from "../types";
import { type NoterLocalDb, localDb } from "./db";

// Reminders read from the device's store (Local First ticket 20): the row is the truth, the
// note's reminder block only says where it sits.

/** A block's reminder: by id, else by its note and block (blocks saved before ids came first). */
export async function findReminder(
  db: NoterLocalDb,
  reminderId: string | null,
  noteId: string,
  blockId: string | null
): Promise<Reminder | null> {
  const byId = reminderId ? await db.reminders.get(reminderId) : undefined;
  if (byId) return byId;
  if (!noteId || !blockId) return null;
  return (await db.reminders.where("[noteId+blockId]").equals([noteId, blockId]).first()) ?? null;
}

/** undefined while the store answers; null when the device has no such reminder. */
export function useLocalReminder(
  reminderId: string | null,
  noteId: string,
  blockId: string | null
): Reminder | null | undefined {
  return useLiveQuery(
    () => findReminder(localDb(), reminderId, noteId, blockId),
    [reminderId, noteId, blockId]
  );
}

export type OpenReminder = Reminder & { noteTitle: string | null };

/** The bell's list: every reminder not done whose note is on the device, soonest first. */
export async function openReminders(db: NoterLocalDb): Promise<OpenReminder[]> {
  const open = (await db.reminders.orderBy("scheduledAt").toArray()).filter((r) => !r.isDone);
  const notes = await db.notes.bulkGet(open.map((r) => r.noteId));
  return open.flatMap((reminder, i) => {
    const note = notes[i];
    return note ? [{ ...reminder, noteTitle: note.title }] : [];
  });
}

const NONE: OpenReminder[] = [];

export function useOpenReminders(): OpenReminder[] {
  return useLiveQuery(() => openReminders(localDb()), []) ?? NONE;
}
