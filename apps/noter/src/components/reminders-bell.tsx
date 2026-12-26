"use client";

import { mutate, pullNow } from "@/lib/local/live";
import { type OpenReminder, useOpenReminders } from "@/lib/local/reminders";
import { cn, iconButtonClass } from "@jf/ui";
import { BellIcon, CheckIcon } from "@phosphor-icons/react";
import * as Popover from "@radix-ui/react-popover";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ShellLink } from "./shell-link";

type ReminderItem = OpenReminder;

function formatDate(date: Date): string {
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

type ReminderRowProps = {
  item: ReminderItem;
  onDone: (id: string) => void;
  onClose: () => void;
};

function ReminderRow({ item, onDone, onClose }: ReminderRowProps) {
  return (
    <div className="flex items-start gap-2 rounded-control p-2 hover:bg-(--surface-100)">
      <ShellLink href={`/note/${item.noteId}`} onClick={onClose} className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-(--text)">{item.title || "Reminder"}</p>
        {item.noteTitle && <p className="truncate text-xs text-(--text-muted)">{item.noteTitle}</p>}
        <p className="mt-0.5 text-xs text-(--text-subtle)">{formatDate(item.scheduledAt)}</p>
      </ShellLink>
      <button
        type="button"
        onClick={() => onDone(item.id)}
        className="mt-0.5 shrink-0 rounded p-1 text-(--text-subtle) hover:bg-(--surface-200) hover:text-(--text-secondary)"
        title="Mark done"
      >
        <CheckIcon size={14} />
      </button>
    </div>
  );
}

export function RemindersBell() {
  const [open, setOpen] = useState(false);
  // The device's reminders, live: a change anywhere in the app shows here at once, offline too.
  const items = useOpenReminders();

  // A pull brings the server's changes (a reminder fired, another device): on mount, every
  // 5 minutes, when the list opens, and when a notification arrives.
  useEffect(() => {
    void pullNow();
    const interval = setInterval(() => void pullNow(), 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (open) void pullNow();
  }, [open]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    function onMessage(event: MessageEvent) {
      if (event.data?.type === "REMINDER_RECEIVED") void pullNow();
    }

    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, []);

  async function markDone(id: string) {
    try {
      await mutate().updateReminder(id, { isDone: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    }
  }

  const { due, upcoming } = useMemo(() => {
    const now = new Date();
    return {
      due: items.filter((r) => r.scheduledAt <= now),
      upcoming: items.filter((r) => r.scheduledAt > now),
    };
  }, [items]);
  const hasDue = due.length > 0;

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label="Reminders"
          className={cn(
            // Round, like the other header buttons (the app switcher, the user menu).
            iconButtonClass({ size: "md", variant: "soft" }),
            "rounded-full"
          )}
        >
          <BellIcon size={20} />
          {hasDue && (
            <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-(--red-500)" />
          )}
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={16}
          className={cn(
            "z-50 w-80 min-w-[120px] rounded-card bg-(--card) p-4 outline-none",
            "shadow-(--shadow-modal)",
            "animate-[overlay-in_0.3s_ease-in-out]"
          )}
        >
          <p className="mb-3 text-sm font-semibold text-(--text)">Reminders</p>

          {items.length === 0 && <p className="text-sm text-(--text-subtle)">No reminders</p>}

          {due.length > 0 && (
            <section>
              <p className="mb-1 text-xs font-medium text-(--error)">Due</p>
              {due.map((r) => (
                <ReminderRow key={r.id} item={r} onDone={markDone} onClose={() => setOpen(false)} />
              ))}
            </section>
          )}

          {due.length > 0 && upcoming.length > 0 && <div className="my-3 h-px bg-(--border)" />}

          {upcoming.length > 0 && (
            <section>
              <p className="mb-1 text-xs font-medium text-(--text-muted)">Upcoming</p>
              {upcoming.map((r) => (
                <ReminderRow key={r.id} item={r} onDone={markDone} onClose={() => setOpen(false)} />
              ))}
            </section>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
