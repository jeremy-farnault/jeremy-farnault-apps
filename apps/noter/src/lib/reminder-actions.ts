"use server";

import { requireAppAccess } from "@jf/auth";
import { ActionError, action } from "@jf/auth/action";
import { db, reminders } from "@jf/db";
import { and, eq } from "drizzle-orm";
import { assertOwnNote } from "./ownership";

export type RepeatRule = "NONE" | "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";

const REPEAT_RULES: readonly string[] = ["NONE", "DAILY", "WEEKLY", "MONTHLY", "YEARLY"];

function assertRepeatRule(rule: unknown): asserts rule is RepeatRule {
  if (typeof rule !== "string" || !REPEAT_RULES.includes(rule)) {
    throw new ActionError("Invalid repeat rule");
  }
}

function assertDate(value: unknown): asserts value is Date {
  if (!(value instanceof Date) || Number.isNaN(value.getTime()))
    throw new ActionError("Invalid date");
}

// ─── Reminder actions ─────────────────────────────────────────────────────────

export const createReminder = action(async function createReminder(
  noteId: string,
  blockId: string,
  title: string,
  scheduledAt: Date,
  repeatRule: RepeatRule
) {
  const userId = await requireAppAccess("noter");
  await assertOwnNote(noteId, userId);
  assertDate(scheduledAt);
  assertRepeatRule(repeatRule);
  const [created] = await db
    .insert(reminders)
    .values({ userId, noteId, blockId, title, scheduledAt, repeatRule })
    .onConflictDoNothing({ target: [reminders.noteId, reminders.blockId] })
    .returning();
  if (created) return created;
  // The block already has its reminder (a retried or double-tapped create): return that one.
  const [existing] = await db
    .select()
    .from(reminders)
    .where(
      and(
        eq(reminders.noteId, noteId),
        eq(reminders.blockId, blockId),
        eq(reminders.userId, userId)
      )
    )
    .limit(1);
  if (!existing) throw new ActionError("Failed to create reminder");
  return existing;
});

export const updateReminder = action(async function updateReminder(
  id: string,
  fields: Partial<{ title: string; scheduledAt: Date; repeatRule: RepeatRule; isDone: boolean }>
) {
  const userId = await requireAppAccess("noter");
  // Only these fields, checked: spreading the client's object would let it set any column,
  // `userId` included.
  const set: Partial<typeof reminders.$inferInsert> = { updatedAt: new Date() };
  if (fields.title !== undefined) {
    if (typeof fields.title !== "string") throw new ActionError("Invalid title");
    set.title = fields.title;
  }
  if (fields.scheduledAt !== undefined) {
    assertDate(fields.scheduledAt);
    set.scheduledAt = fields.scheduledAt;
  }
  if (fields.repeatRule !== undefined) {
    assertRepeatRule(fields.repeatRule);
    set.repeatRule = fields.repeatRule;
  }
  if (fields.isDone !== undefined) {
    if (typeof fields.isDone !== "boolean") throw new ActionError("Invalid done flag");
    set.isDone = fields.isDone;
  }
  await db
    .update(reminders)
    .set(set)
    .where(and(eq(reminders.id, id), eq(reminders.userId, userId)));
});

export const deleteReminder = action(async function deleteReminder(id: string) {
  const userId = await requireAppAccess("noter");
  await db.delete(reminders).where(and(eq(reminders.id, id), eq(reminders.userId, userId)));
});
