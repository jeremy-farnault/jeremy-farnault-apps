import type { NoterLocalDb } from "./db";

// Whether a reminder's notification is out of date on this device (Local First ticket 21): the
// server's cron keeps firing until the device's changes reach it, so a reminder deleted or done
// offline would still notify. Only a change waiting in the outbox counts. A reminder missing
// from the device proves nothing (made on another device, not synced here yet), so it notifies.

/**
 * True when the device holds a change, not yet on the server, that deletes the reminder, marks
 * it done, or deletes or archives its note (directly, or through one of its folders). Any doubt
 * (no id, an unreadable store) means false: a missed reminder is worse than an extra one.
 */
export async function isReminderSettledLocally(
  db: NoterLocalDb,
  reminderId: string | undefined,
  noteId: string | undefined
): Promise<boolean> {
  if (!reminderId) return false;
  const queued = await db.outbox.toArray();
  for (const { op } of queued) {
    if (op.type === "reminder.delete" && op.id === reminderId) return true;
    if (op.type === "reminder.update" && op.id === reminderId && op.fields.isDone === true) {
      return true;
    }
    if (op.type === "note.delete" && op.id === noteId) return true;
    if (op.type === "note.setArchived" && op.id === noteId && op.archivedAt !== null) return true;
  }
  // A folder deleted or archived offline takes the note along: the device's copy shows it.
  const folderChange = queued.some(
    ({ op }) =>
      op.type === "folder.delete" || (op.type === "folder.setArchived" && op.archivedAt !== null)
  );
  if (folderChange && noteId) {
    const note = await db.notes.get(noteId);
    if (!note || note.archivedAt !== null) return true;
  }
  return false;
}
