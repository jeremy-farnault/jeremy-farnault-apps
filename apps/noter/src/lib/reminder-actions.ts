"use server";

import { auth } from "@jf/auth";
import { db, reminders } from "@jf/db";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { assertOwnNote } from "./ownership";

export type RepeatRule = "NONE" | "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";

const REPEAT_RULES: readonly string[] = ["NONE", "DAILY", "WEEKLY", "MONTHLY", "YEARLY"];

function assertRepeatRule(rule: unknown): asserts rule is RepeatRule {
  if (typeof rule !== "string" || !REPEAT_RULES.includes(rule)) {
    throw new Error("Invalid repeat rule");
  }
}

function assertDate(value: unknown): asserts value is Date {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) throw new Error("Invalid date");
}

async function getAuthUserId(): Promise<string> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) throw new Error("Unauthorized");
  return session.user.id;
}

// ─── Reminder actions ─────────────────────────────────────────────────────────

export async function createReminder(
  noteId: string,
  blockId: string,
  title: string,
  scheduledAt: Date,
  repeatRule: RepeatRule
) {
  const userId = await getAuthUserId();
  await assertOwnNote(noteId, userId);
  assertDate(scheduledAt);
  assertRepeatRule(repeatRule);
  const [reminder] = await db
    .insert(reminders)
    .values({ userId, noteId, blockId, title, scheduledAt, repeatRule })
    .returning();
  if (!reminder) throw new Error("Failed to create reminder");
  return reminder;
}

export async function updateReminder(
  id: string,
  fields: Partial<{ title: string; scheduledAt: Date; repeatRule: RepeatRule; isDone: boolean }>
) {
  const userId = await getAuthUserId();
  // Only these fields, checked: spreading the client's object would let it set any column,
  // `userId` included.
  const set: Partial<typeof reminders.$inferInsert> = { updatedAt: new Date() };
  if (fields.title !== undefined) {
    if (typeof fields.title !== "string") throw new Error("Invalid title");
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
    if (typeof fields.isDone !== "boolean") throw new Error("Invalid done flag");
    set.isDone = fields.isDone;
  }
  await db
    .update(reminders)
    .set(set)
    .where(and(eq(reminders.id, id), eq(reminders.userId, userId)));
}

export async function deleteReminder(id: string) {
  const userId = await getAuthUserId();
  await db.delete(reminders).where(and(eq(reminders.id, id), eq(reminders.userId, userId)));
}
