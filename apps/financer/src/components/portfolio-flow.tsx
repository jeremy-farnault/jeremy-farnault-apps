"use client";

import { clearFlow, setFlow } from "@/lib/actions";
import { unwrap } from "@jf/auth/action";
import { TextInput } from "@jf/ui";
import { CheckIcon, XIcon } from "@phosphor-icons/react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

/**
 * A source's net flow for the month, in its currency: money in positive, money out negative.
 * Until one is recorded the input is pre-filled with 0 and the tick saves it, so a month where
 * nothing moved takes one click; the cross clears a recorded flow back to missing.
 */
export function FlowField({
  sourceId,
  name,
  currency,
  month,
  flow,
}: {
  sourceId: string;
  name: string;
  currency: string;
  month: string;
  /** The recorded flow; null when none is (missing, not 0). */
  flow: number | null;
}) {
  const recorded = flow !== null;
  const saved = recorded ? flow.toFixed(2) : "";
  const [draft, setDraft] = useState(recorded ? saved : "0");
  const [error, setError] = useState<string | undefined>();
  const [isPending, startTransition] = useTransition();
  // Not recorded yet: the pre-filled 0 is there to be confirmed.
  const canSave = !recorded || draft.trim() !== saved;

  function save() {
    if (!canSave || isPending) return;
    const value = draft.trim();
    if (!value || !Number.isFinite(Number(value))) {
      setError("Enter a number (negative for money out)");
      return;
    }
    startTransition(async () => {
      try {
        await unwrap(setFlow(sourceId, month, value));
        toast.success(`${name}'s net flow saved`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  function clear() {
    startTransition(async () => {
      try {
        await unwrap(clearFlow(sourceId, month));
        toast.success(`${name}'s net flow cleared`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 text-xs text-(--text-secondary)">
          Net flow
          {!recorded && <span className="text-(--text-muted)"> · not recorded</span>}
        </span>
        <span className="shrink-0 text-xs text-(--text-muted)">{currency}</span>
        <div className="w-28 shrink-0">
          <TextInput
            value={draft}
            onChange={(v) => {
              setDraft(v);
              setError(undefined);
            }}
            onKeyDown={(e) => e.key === "Enter" && save()}
            placeholder="0"
            disabled={isPending}
          />
        </div>
        {canSave ? (
          <button
            type="button"
            onClick={save}
            disabled={isPending}
            aria-label={`Save ${name}'s net flow`}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text)"
          >
            <CheckIcon size={16} />
          </button>
        ) : (
          <button
            type="button"
            onClick={clear}
            disabled={isPending}
            aria-label={`Clear ${name}'s net flow`}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-(--text-muted) hover:bg-(--surface-200) hover:text-(--text)"
          >
            <XIcon size={14} />
          </button>
        )}
      </div>
      {error && <p className="pl-1 text-xs text-(--error)">{error}</p>}
    </div>
  );
}
