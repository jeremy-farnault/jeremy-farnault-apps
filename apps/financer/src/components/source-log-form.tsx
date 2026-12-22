"use client";

import { type ActionResult, unwrap } from "@jf/auth/action";
import { Select, SelectItem, TextInput } from "@jf/ui";
import { formatMonth } from "@jf/ui/dates";
import { MinusIcon, PlusIcon } from "@phosphor-icons/react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

/**
 * The "one value per source for a month" form behind Log income and Log assets, without
 * the modal around it, so a page (the Month Wizard) can host it too. The hook holds the
 * rows and the save; `SourceLogFields` draws them.
 */

// An entry is always in its source's currency, so a row has none of its own.
export type SourceLogRow = { sourceId: string; value: string };

export type SourceOption = { id: string; label: string; currency: string };

const EMPTY_ROW: SourceLogRow = { sourceId: "", value: "" };

export function useSourceLogForm({
  month,
  valueError,
  save,
  onDone,
}: {
  month: string;
  /** Why a filled value can't be saved, or undefined when it can. */
  valueError: (value: string) => string | undefined;
  /** Saves every valid row in one request. */
  save: (month: string, rows: SourceLogRow[]) => Promise<ActionResult<unknown>>;
  /** After a save, or a submit with nothing filled in. */
  onDone: () => void;
}) {
  const [rows, setRows] = useState<SourceLogRow[]>([EMPTY_ROW]);
  const [errors, setErrors] = useState<(string | undefined)[]>([undefined]);
  const [isPending, startTransition] = useTransition();

  function reset() {
    setRows([EMPTY_ROW]);
    setErrors([undefined]);
  }

  function addRow() {
    setRows((prev) => [...prev, EMPTY_ROW]);
    setErrors((prev) => [...prev, undefined]);
  }

  function removeRow(idx: number) {
    setRows((prev) => prev.filter((_, i) => i !== idx));
    setErrors((prev) => prev.filter((_, i) => i !== idx));
  }

  function updateRow(idx: number, field: keyof SourceLogRow, val: string) {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: val } : r)));
    setErrors((prev) => prev.map((e, i) => (i === idx ? undefined : e)));
  }

  function submit() {
    const nonBlank = rows
      .map((row, idx) => ({ row, idx }))
      .filter(({ row }) => row.sourceId || row.value.trim());

    if (nonBlank.length === 0) {
      onDone();
      return;
    }

    const newErrors: (string | undefined)[] = rows.map(() => undefined);
    let hasErrors = false;
    for (const { row, idx } of nonBlank) {
      const error = row.sourceId ? valueError(row.value) : "Select a source";
      if (error) {
        newErrors[idx] = error;
        hasErrors = true;
      }
    }
    if (hasErrors) {
      setErrors(newErrors);
      return;
    }

    const validRows = nonBlank.map(({ row }) => row);
    startTransition(async () => {
      try {
        await unwrap(save(month, validRows));
        toast.success("Entries saved");
        onDone();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  return { month, rows, errors, isPending, reset, addRow, removeRow, updateRow, submit };
}

export type SourceLogForm = ReturnType<typeof useSourceLogForm>;

export function SourceLogFields({
  form,
  sources,
  showMonth = true,
}: {
  form: SourceLogForm;
  sources: SourceOption[];
  /** The "For: <month>" line; a page that names the month itself turns it off. */
  showMonth?: boolean;
}) {
  return (
    <div className="flex flex-col gap-4">
      {showMonth && (
        <p className="text-sm text-(--text-secondary)">For: {formatMonth(form.month)}</p>
      )}
      <div className="flex flex-col gap-2 max-h-[60vh] overflow-y-auto">
        {form.rows.map((row, idx) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: rows are transient form entries with no stable ID
          <div key={idx} className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <Select
                  value={row.sourceId}
                  onValueChange={(v) => form.updateRow(idx, "sourceId", v)}
                  placeholder="Source"
                >
                  {sources.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.label}
                    </SelectItem>
                  ))}
                </Select>
              </div>
              <span className="w-10 shrink-0 text-center text-xs text-(--text-muted)">
                {sources.find((s) => s.id === row.sourceId)?.currency}
              </span>
              <div className="w-24 shrink-0">
                <TextInput
                  value={row.value}
                  onChange={(v) => form.updateRow(idx, "value", v)}
                  placeholder="Amount"
                />
              </div>
              <button
                type="button"
                onClick={() => form.removeRow(idx)}
                aria-label="Remove row"
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text) ${idx === 0 ? "invisible" : ""}`}
              >
                <MinusIcon size={16} />
              </button>
            </div>
            {form.errors[idx] && <p className="pl-1 text-xs text-(--error)">{form.errors[idx]}</p>}
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={form.addRow}
        className="flex items-center gap-1 self-start text-sm text-(--text-secondary) hover:text-(--text)"
      >
        <PlusIcon size={14} />
        Add row
      </button>
    </div>
  );
}
