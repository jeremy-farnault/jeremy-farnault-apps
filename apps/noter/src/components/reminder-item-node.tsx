"use client";

import { usePushSubscription } from "@/hooks/use-push-subscription";
import { mutate } from "@/lib/local/live";
import { useLocalReminder } from "@/lib/local/reminders";
import type { RepeatRule } from "@/lib/sync-protocol";
import { DatePicker, Select, SelectItem, TimeInput, cn, iconButtonClass } from "@jf/ui";
import { BellIcon, CheckIcon, TrashIcon, XIcon } from "@phosphor-icons/react";
import { Node, NodeViewWrapper, ReactNodeViewRenderer } from "@tiptap/react";
import type { NodeViewProps } from "@tiptap/react";
import { useState } from "react";
import { toast } from "sonner";

// ─── Node view component ──────────────────────────────────────────────────────

function toISODate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function toTimeStr(date: Date): string {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

type ReminderAttrs = {
  blockId: string;
  reminderId: string | null;
  title: string;
  scheduledAt: string | null;
  repeatRule: RepeatRule;
  isDone: boolean;
};

function ReminderItemNodeView({ node, updateAttributes, deleteNode, extension }: NodeViewProps) {
  const attrs = node.attrs as ReminderAttrs;
  const { blockId } = attrs;
  const noteId: string = (extension as { options: { noteId: string } }).options.noteId;

  // The reminder row is the truth (Local First ticket 20). The block's attributes are only a
  // cache, written for previews (renderToHtml) and shown while the store answers.
  const row = useLocalReminder(attrs.reminderId, noteId, blockId);
  const isDraft = row === null && !attrs.scheduledAt; // inserted, never saved
  const isGone = row === null && !!attrs.scheduledAt; // saved once, the row is gone
  const reminderId = row?.id ?? null;
  const title = row ? row.title : attrs.title;
  const scheduledAt = row ? row.scheduledAt.toISOString() : attrs.scheduledAt;
  const repeatRule: RepeatRule = row ? row.repeatRule : (attrs.repeatRule ?? "NONE");
  const isDone = row ? row.isDone : attrs.isDone;

  const { requestPushSubscription } = usePushSubscription();

  const initialDateTime = scheduledAt ? new Date(scheduledAt) : new Date();

  const [pickerOpen, setPickerOpen] = useState(!attrs.scheduledAt);
  const [localTitle, setLocalTitle] = useState<string>(title ?? "");
  const [localRepeat, setLocalRepeat] = useState<RepeatRule>(repeatRule);
  const [localDate, setLocalDate] = useState<string>(toISODate(initialDateTime));
  const [localTime, setLocalTime] = useState<string>(toTimeStr(initialDateTime));

  async function handleConfirm(date: Date) {
    const fields = { title: localTitle || "Reminder", scheduledAt: date, repeatRule: localRepeat };
    // The block first, with no await before it: whatever happens next, it names its row. The
    // row is written and queued right after, before the note's body (which saves on a debounce).
    const id = reminderId ?? attrs.reminderId ?? crypto.randomUUID();
    updateAttributes({ ...fields, reminderId: id, scheduledAt: date.toISOString() });
    setPickerOpen(false);
    try {
      if (row) {
        await mutate().updateReminder(row.id, fields);
      } else {
        await mutate().createReminder({ noteId, blockId, ...fields }, id);
        requestPushSubscription();
      }
    } catch {
      toast.error("Failed to save reminder");
    }
  }

  function handleCancel() {
    if (isDraft) {
      deleteNode();
    } else {
      setLocalTitle(title ?? "");
      setLocalRepeat(repeatRule);
      setPickerOpen(false);
    }
  }

  function handlePickerConfirm() {
    const parts = localDate.split("-").map(Number);
    const timeParts = localTime.split(":").map(Number);
    const date = new Date(
      parts[0] ?? 0,
      (parts[1] ?? 1) - 1,
      parts[2] ?? 1,
      timeParts[0] ?? 0,
      timeParts[1] ?? 0,
      0,
      0
    );
    handleConfirm(date);
  }

  async function handleDelete() {
    deleteNode();
    if (reminderId) await mutate().deleteReminder(reminderId);
  }

  async function handleToggleDone() {
    if (!reminderId) return;
    const next = !isDone;
    updateAttributes({ isDone: next });
    await mutate().updateReminder(reminderId, { isDone: next });
  }

  if (isGone) {
    return (
      <NodeViewWrapper>
        <div className="flex items-center gap-2 rounded-card border border-(--border) bg-(--surface-100) px-3 py-2 text-sm opacity-50">
          <BellIcon size={14} className="shrink-0 text-(--text-muted)" />
          <span className="flex-1 truncate text-(--text-subtle)">Reminder deleted</span>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              deleteNode();
            }}
            className={iconButtonClass()}
            title="Remove"
            aria-label="Remove"
          >
            <XIcon size={14} />
          </button>
        </div>
      </NodeViewWrapper>
    );
  }

  const formattedDate = scheduledAt
    ? new Date(scheduledAt).toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  const isDue = !!(scheduledAt && !isDone && new Date(scheduledAt) <= new Date());

  return (
    <NodeViewWrapper>
      <div
        className={cn(
          "flex items-center gap-2 rounded-card border border-(--border)",
          "bg-(--surface-100) px-3 py-2 text-sm",
          isDone && "opacity-50",
          isDue && "border-(--error)/50"
        )}
      >
        <BellIcon size={14} className="shrink-0 text-(--text-muted)" />
        <span className={cn("flex-1 truncate", isDone && "line-through text-(--text-subtle)")}>
          {title || "Reminder"}
        </span>
        {formattedDate && (
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              setPickerOpen(true);
            }}
            className="shrink-0 text-xs text-(--text-muted) hover:text-(--text)"
          >
            {formattedDate}
          </button>
        )}
        {repeatRule !== "NONE" && (
          <span className="shrink-0 rounded px-1.5 py-0.5 text-xs bg-(--surface-200) text-(--text-secondary)">
            {repeatRule.toLowerCase()}
          </span>
        )}
        {reminderId && (
          <div className="flex">
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                handleToggleDone();
              }}
              className={iconButtonClass()}
              title="Toggle done"
            >
              <CheckIcon size={14} />
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                handleDelete();
              }}
              className={iconButtonClass({ tone: "danger" })}
              title="Delete reminder"
            >
              <TrashIcon size={14} />
            </button>
          </div>
        )}
      </div>

      {pickerOpen && (
        <div className="mt-1 rounded-card border border-(--border) bg-(--card) overflow-hidden">
          <div className="flex flex-col gap-3 p-3 border-b border-(--border)">
            <input
              value={localTitle}
              onChange={(e) => setLocalTitle(e.target.value)}
              placeholder="Reminder title"
              className="rounded-control bg-(--lift-150) lift-edge px-3 py-2 text-sm outline-none"
            />
            <Select
              value={localRepeat}
              onValueChange={(v) => setLocalRepeat(v as RepeatRule)}
              placeholder="Repeat"
            >
              <SelectItem value="NONE">No repeat</SelectItem>
              <SelectItem value="DAILY">Daily</SelectItem>
              <SelectItem value="WEEKLY">Weekly</SelectItem>
              <SelectItem value="MONTHLY">Monthly</SelectItem>
              <SelectItem value="YEARLY">Yearly</SelectItem>
            </Select>
            <div className="flex flex-col gap-3 sm:flex-row">
              <DatePicker value={localDate} onChange={setLocalDate} accentColor="var(--primary)" />
              <TimeInput
                value={localTime}
                onChange={setLocalTime}
                accentColor="var(--primary)"
                align="end"
              />
            </div>
          </div>
          <div className="flex flex-row justify-end gap-2 p-2">
            <button
              type="button"
              onClick={handleCancel}
              aria-label="Cancel"
              title="Cancel"
              className={iconButtonClass()}
            >
              <XIcon size={14} />
            </button>
            <button
              type="button"
              onClick={handlePickerConfirm}
              aria-label="Save reminder"
              title="Save reminder"
              className={iconButtonClass()}
            >
              <CheckIcon size={14} />
            </button>
          </div>
        </div>
      )}
    </NodeViewWrapper>
  );
}

// ─── Node extension ───────────────────────────────────────────────────────────

export const ReminderItemExtension = Node.create<{ noteId: string }>({
  name: "reminderItem",
  group: "block",
  atom: true,
  draggable: true,

  addOptions() {
    return { noteId: "" };
  },

  addAttributes() {
    return {
      blockId: { default: null },
      reminderId: { default: null },
      title: { default: "" },
      scheduledAt: { default: null },
      repeatRule: { default: "NONE" },
      isDone: { default: false },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="reminderItem"]' }];
  },

  renderHTML({ HTMLAttributes }: { HTMLAttributes: Record<string, unknown> }) {
    return ["div", { "data-type": "reminderItem", ...HTMLAttributes }];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ReminderItemNodeView);
  },
});
