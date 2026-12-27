import { isStale, nextScheduledAt } from "@/lib/reminder-schedule";
import { db, notes, pushSubscriptions, reminders } from "@jf/db";
import { and, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import webpush from "web-push";

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  webpush.setVapidDetails(
    "mailto:no-reply@jeremyfarnault.com",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  );

  const now = new Date();

  const dueReminders = await db
    .select({
      id: reminders.id,
      userId: reminders.userId,
      noteId: reminders.noteId,
      title: reminders.title,
      repeatRule: reminders.repeatRule,
      scheduledAt: reminders.scheduledAt,
      noteTitle: notes.title,
    })
    .from(reminders)
    .innerJoin(notes, eq(reminders.noteId, notes.id))
    .where(
      and(
        lte(reminders.scheduledAt, now),
        eq(reminders.isDone, false),
        // A reminder follows its note and its block: none while the note is archived, none
        // once the block is gone from the body. They are left as they are, so an undo or a
        // restore brings them back (a reminder long past due then moves on without a push).
        isNull(notes.archivedAt),
        sql`strpos(${notes.body}, ${reminders.blockId}) > 0`
      )
    );

  const userIds = [...new Set(dueReminders.map((r) => r.userId))];
  const allSubscriptions = userIds.length
    ? await db.select().from(pushSubscriptions).where(inArray(pushSubscriptions.userId, userIds))
    : [];
  const subscriptionsByUser = new Map<string, typeof allSubscriptions>();
  for (const sub of allSubscriptions) {
    const list = subscriptionsByUser.get(sub.userId) ?? [];
    list.push(sub);
    subscriptionsByUser.set(sub.userId, list);
  }

  let pushed = 0;
  for (const reminder of dueReminders) {
    // Too old to be useful: move it on without a push (see STALE_AFTER_MS).
    const subscriptions = isStale(reminder.scheduledAt, now)
      ? []
      : (subscriptionsByUser.get(reminder.userId) ?? []);
    if (subscriptions.length > 0) pushed += 1;

    const payload = JSON.stringify({
      // Lets a device that deleted or completed it offline stay quiet (Local First ticket 21).
      reminderId: reminder.id,
      title: reminder.title,
      body: reminder.noteTitle ?? "",
      noteId: reminder.noteId,
      url: `/note/${reminder.noteId}`,
    });

    for (const sub of subscriptions) {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload
        );
      } catch (err: unknown) {
        if ((err as { statusCode?: number }).statusCode === 410) {
          await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, sub.id));
        } else {
          console.error(`[cron] Push failed for subscription ${sub.id}:`, err);
        }
      }
    }

    if (reminder.repeatRule === "NONE") {
      await db
        .update(reminders)
        .set({ isDone: true, firedAt: now, updatedAt: now })
        .where(eq(reminders.id, reminder.id));
    } else {
      await db
        .update(reminders)
        .set({
          scheduledAt: nextScheduledAt(reminder.scheduledAt, reminder.repeatRule, now),
          firedAt: now,
          updatedAt: now,
        })
        .where(eq(reminders.id, reminder.id));
    }
  }

  return NextResponse.json({ ok: true, processed: dueReminders.length, pushed });
}
