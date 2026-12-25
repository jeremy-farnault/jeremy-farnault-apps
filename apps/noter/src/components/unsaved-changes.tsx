"use client";

import { localDb } from "@/lib/local/db";
import { type FailedGroup, failedGroups } from "@/lib/local/failed-changes";
import { flushNow, pullNow, useOutboxCounts } from "@/lib/local/live";
import { discardEntity, retryEntity } from "@/lib/local/outbox";
import { ActionModal, Button, cn, iconButtonClass } from "@jf/ui";
import { WarningIcon } from "@phosphor-icons/react";
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";

const KIND: Record<FailedGroup["entity"], string> = {
  folder: "Folder",
  note: "Note",
  reminder: "Reminder",
};

function Group({ group }: { group: FailedGroup }) {
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="flex items-center gap-3 rounded-control p-2 hover:bg-(--surface-100)">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-(--text)">{group.label}</p>
        <p className="truncate text-xs text-(--text-muted)">
          {KIND[group.entity]} · {group.count} {group.count === 1 ? "change" : "changes"} ·{" "}
          {group.error}
        </p>
      </div>
      <Button
        variant="secondary"
        size="sm"
        disabled={busy}
        onClick={() =>
          run(async () => {
            await retryEntity(localDb(), group.entityId);
            await flushNow();
          })
        }
      >
        Retry
      </Button>
      <Button
        variant="ghost"
        size="sm"
        disabled={busy}
        onClick={() =>
          run(async () => {
            // The device's copy goes back to the server's with a full pull.
            await discardEntity(localDb(), group.entityId);
            await pullNow();
          })
        }
      >
        Discard
      </Button>
    </li>
  );
}

/**
 * The header's warning when the server refused changes: they're never dropped silently. It
 * opens a list by note or folder, each with Retry (send again) and Discard (take the server's
 * version back). Hidden when nothing was refused.
 */
export function UnsavedChanges() {
  const { failed } = useOutboxCounts();
  const [open, setOpen] = useState(false);
  const groups = useLiveQuery(() => (open ? failedGroups(localDb()) : []), [open, failed]) ?? [];
  if (failed === 0 && !open) return null;
  const label = `${failed} ${failed === 1 ? "change" : "changes"} couldn't be saved`;

  return (
    <>
      <button
        type="button"
        aria-label={label}
        title={label}
        onClick={() => setOpen(true)}
        className={cn(iconButtonClass({ size: "md", variant: "soft" }), "rounded-full")}
      >
        <WarningIcon size={20} className="text-(--red-500)" />
        <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-(--red-500) px-1 text-[10px] leading-4 text-(--text-on-strong-hue)">
          {failed}
        </span>
      </button>
      <ActionModal
        isOpen={open}
        onClose={() => setOpen(false)}
        size="large"
        title={failed === 0 ? "All changes saved" : label}
        paragraph="Retry sends them again. Discard drops them and brings back the saved version."
        content={
          <ul className="flex flex-col gap-1">
            {groups.map((group) => (
              <Group key={group.entityId} group={group} />
            ))}
          </ul>
        }
      />
    </>
  );
}
