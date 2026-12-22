"use client";

import { createSpendingEntries } from "@/lib/actions";
import { CURRENCIES } from "@/lib/constants";
import { categoryTotals, parseQuickEntry } from "@/lib/quick-entry";
import { unwrap } from "@jf/auth/action";
import { Select, SelectItem, TextInput } from "@jf/ui";
import { formatMonth } from "@jf/ui/dates";
import { formatAmount } from "@jf/ui/numbers";
import { MinusIcon, PlusIcon } from "@phosphor-icons/react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

/**
 * The Log spending form (quick-entry line, rows, totals per category) without the modal
 * around it, so a page (the Month Wizard) can host it too. The hook holds the rows and
 * the save; `SpendingLogFields` draws them.
 */

type SpendingLogRow = { value: string; category: string; currency: string };

/** A total for one category in one currency (last month's, for placeholders). */
type CategoryTotal = { category: string; currency: string; total: number };

/** A value as typed into an input: two decimals at most, no grouping. */
const asInput = (value: number) => String(Math.round(value * 100) / 100);

export function useSpendingLogForm({
  month,
  homeCurrency,
  categories,
  onDone,
}: {
  month: string;
  homeCurrency: string;
  /** Every category a row can take, sorted. */
  categories: string[];
  /** After a save, or a submit with nothing filled in. */
  onDone: () => void;
}) {
  // Rows come from the quick-entry line (or Add row): the form starts with none.
  const [rows, setRows] = useState<SpendingLogRow[]>([]);
  const [errors, setErrors] = useState<(string | undefined)[]>([]);
  const [quickLine, setQuickLine] = useState("");
  // The currency of rows from the quick-entry line, unless a line names its own.
  const [sessionCurrency, setSessionCurrency] = useState(homeCurrency);
  const [isPending, startTransition] = useTransition();

  const quickEntry = parseQuickEntry(quickLine, {
    categories,
    currencies: CURRENCIES,
    sessionCurrency,
  });

  function reset() {
    setRows([]);
    setErrors([]);
    setQuickLine("");
    setSessionCurrency(homeCurrency);
  }

  function addRow() {
    setRows((prev) => [...prev, { value: "", category: "", currency: sessionCurrency }]);
    setErrors((prev) => [...prev, undefined]);
  }

  /**
   * Enter on the quick-entry line adds its row at the bottom and clears the line, which keeps
   * focus. A line that can't be read adds nothing and keeps its text, with the reason shown.
   * Enter never reaches a surrounding modal, which would otherwise Save: saving stays on its
   * button. Escape clears the line.
   */
  function handleQuickLineKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      setQuickLine("");
      return;
    }
    if (e.key !== "Enter") return;
    e.preventDefault();
    e.stopPropagation();
    if (!quickEntry?.ok) return;
    setRows((prev) => [...prev, quickEntry.row]);
    setErrors((prev) => [...prev, undefined]);
    setQuickLine("");
  }

  /** Appends rows, e.g. last month's totals for "Same as last month". */
  function addRows(added: SpendingLogRow[]) {
    setRows((prev) => [...prev, ...added]);
    setErrors((prev) => [...prev, ...added.map(() => undefined)]);
  }

  function removeRow(idx: number) {
    setRows((prev) => prev.filter((_, i) => i !== idx));
    setErrors((prev) => prev.filter((_, i) => i !== idx));
  }

  function updateRow(idx: number, field: keyof SpendingLogRow, val: string) {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: val } : r)));
    setErrors((prev) => prev.map((e, i) => (i === idx ? undefined : e)));
  }

  function submit() {
    const nonBlank = rows
      .map((row, idx) => ({ row, idx }))
      .filter(({ row }) => row.value.trim() || row.category);

    if (nonBlank.length === 0) {
      onDone();
      return;
    }

    const newErrors: (string | undefined)[] = rows.map(() => undefined);
    let hasErrors = false;
    for (const { row, idx } of nonBlank) {
      if (!row.category) {
        newErrors[idx] = "Select a category";
        hasErrors = true;
      } else if (!Number(row.value) || Number(row.value) <= 0) {
        newErrors[idx] = "Enter a positive number";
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
        // One request for every row: all saved or none, so a retry after an error is safe.
        await unwrap(createSpendingEntries(month, validRows));
        toast.success("Entries saved");
        onDone();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  return {
    month,
    categories,
    rows,
    errors,
    quickLine,
    setQuickLine,
    quickEntry,
    handleQuickLineKeyDown,
    sessionCurrency,
    setSessionCurrency,
    // What a save would write, per category and currency: to check against the banking app.
    totals: categoryTotals(rows),
    isPending,
    reset,
    addRow,
    addRows,
    removeRow,
    updateRow,
    submit,
  };
}

export type SpendingLogForm = ReturnType<typeof useSpendingLogForm>;

export function SpendingLogFields({
  form,
  showMonth = true,
  lastMonth,
}: {
  form: SpendingLogForm;
  /** The "For: <month>" line; a page that names the month itself turns it off. */
  showMonth?: boolean;
  /** Last month's totals: a row's amount placeholder, and its "Same" button. */
  lastMonth?: CategoryTotal[];
}) {
  const lastFor = (row: SpendingLogRow) =>
    lastMonth?.find((t) => t.category === row.category && t.currency === row.currency)?.total;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-(--text-secondary)">
          {showMonth ? `For: ${formatMonth(form.month)}` : ""}
        </p>
        <div className="w-24 shrink-0">
          <Select
            value={form.sessionCurrency}
            onValueChange={form.setSessionCurrency}
            placeholder="Currency"
          >
            {CURRENCIES.map((c) => (
              <SelectItem key={c} value={c}>
                {c}
              </SelectItem>
            ))}
          </Select>
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <TextInput
          value={form.quickLine}
          onChange={form.setQuickLine}
          onKeyDown={form.handleQuickLineKeyDown}
          placeholder="45 gr: an amount, then the start of a category"
          autoFocus
        />
        <p
          aria-live="polite"
          className={`min-h-4 pl-1 text-xs ${form.quickEntry && !form.quickEntry.ok ? "text-(--error)" : "text-(--text-secondary)"}`}
        >
          {form.quickEntry === null
            ? ""
            : form.quickEntry.ok
              ? `${form.quickEntry.row.value} ${form.quickEntry.row.currency} → ${form.quickEntry.row.category}`
              : form.quickEntry.error}
        </p>
      </div>
      <div className="flex flex-col gap-2 max-h-[60vh] overflow-y-auto">
        {form.rows.map((row, idx) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: rows are transient form entries with no stable ID
          <div key={idx} className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <div className="w-28 shrink-0">
                <TextInput
                  value={row.value}
                  onChange={(v) => form.updateRow(idx, "value", v)}
                  placeholder={
                    lastFor(row) !== undefined ? formatAmount(lastFor(row) ?? 0) : "Amount"
                  }
                />
              </div>
              <div className="flex-1">
                <Select
                  value={row.category}
                  onValueChange={(v) => form.updateRow(idx, "category", v)}
                  placeholder="Category"
                >
                  {form.categories.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </Select>
              </div>
              <div className="w-24 shrink-0">
                <Select
                  value={row.currency}
                  onValueChange={(v) => form.updateRow(idx, "currency", v)}
                  placeholder="Currency"
                >
                  {CURRENCIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </Select>
              </div>
              {lastMonth && (
                <button
                  type="button"
                  onClick={() => {
                    const last = lastFor(row);
                    if (last !== undefined) form.updateRow(idx, "value", asInput(last));
                  }}
                  disabled={lastFor(row) === undefined}
                  aria-label="Same as last month"
                  className="w-12 shrink-0 rounded-control px-1 py-1.5 text-xs text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text) disabled:invisible"
                >
                  Same
                </button>
              )}
              <button
                type="button"
                onClick={() => form.removeRow(idx)}
                aria-label="Remove row"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text)"
              >
                <MinusIcon size={16} />
              </button>
            </div>
            {form.errors[idx] && <p className="pl-1 text-xs text-(--error)">{form.errors[idx]}</p>}
          </div>
        ))}
      </div>
      {form.totals.length > 0 && (
        <ul
          aria-label="Totals per category"
          className="flex flex-wrap gap-x-4 gap-y-1 border-t border-(--border) pt-3 text-sm"
        >
          {form.totals.map((t) => (
            <li key={`${t.category}-${t.currency}`}>
              <span className="text-(--text-secondary)">{t.category}</span>{" "}
              <span className="tabular-nums">
                {formatAmount(t.total)} {t.currency}
              </span>
            </li>
          ))}
        </ul>
      )}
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
