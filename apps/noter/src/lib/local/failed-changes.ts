import type { NoterLocalDb, OutboxEntity, OutboxItem } from "./db";

/** A row's refused changes, for the panel behind the "couldn't be saved" badge. */
export type FailedGroup = {
  entityId: string;
  entity: OutboxEntity;
  /** The row's title on the device, else from the change itself. */
  label: string;
  count: number;
  /** The first refusal's reason (the others usually wait behind it). */
  error: string;
};

const FALLBACK: Record<OutboxEntity, string> = {
  folder: "Untitled folder",
  note: "Untitled note",
  reminder: "Reminder",
};

function labelFromOp(item: OutboxItem): string | undefined {
  const op = item.op as { title?: unknown; name?: unknown };
  const value = typeof op.title === "string" ? op.title : op.name;
  return typeof value === "string" && value.trim() ? value : undefined;
}

/** The refused changes, one group per row, in the order they were made. */
export async function failedGroups(db: NoterLocalDb): Promise<FailedGroup[]> {
  const failed = (await db.outbox.where("status").equals("failed").toArray()).sort(
    (a, b) => (a.seq ?? 0) - (b.seq ?? 0)
  );
  const groups = new Map<string, FailedGroup>();
  for (const item of failed) {
    const group = groups.get(item.entityId);
    if (group) {
      group.count++;
      continue;
    }
    const row =
      item.entity === "folder"
        ? (await db.folders.get(item.entityId))?.name
        : item.entity === "note"
          ? (await db.notes.get(item.entityId))?.title
          : (await db.reminders.get(item.entityId))?.title;
    groups.set(item.entityId, {
      entityId: item.entityId,
      entity: item.entity,
      label: row?.trim() || labelFromOp(item) || FALLBACK[item.entity],
      count: 1,
      error: item.lastError ?? "Refused",
    });
  }
  return [...groups.values()];
}
