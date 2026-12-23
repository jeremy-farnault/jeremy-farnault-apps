"use client";

import { type ActionResult, unwrap } from "@jf/auth/action";
import { Button, TextInput, cardClass, cn } from "@jf/ui";
import { formatAmount } from "@jf/ui/numbers";
import { CaretRightIcon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

/**
 * A wizard step that takes one value per item (income per source, a value per asset): the
 * items still missing, each with last month's value as its placeholder, and the items
 * already filled in folded under "Done (N)". A second sitting sees only what's left, and a
 * value from the first can still be corrected.
 *
 * "Same as last month" copies placeholders into the inputs; nothing is saved until Next.
 */

export type MissingValue = {
  id: string;
  name: string;
  currency?: string;
  detail?: string;
  /** Last month's value, when there was one. */
  lastMonth?: number;
};

export type FilledValue = {
  id: string;
  name: string;
  currency?: string;
  entries: { id: string; value: number }[];
};

/** A value as typed into an input: two decimals at most, no grouping. */
const asInput = (value: number) => String(Math.round(value * 100) / 100);

export function MonthCloseValues({
  missing,
  done,
  nextHref,
  valueError,
  save,
  updateEntry,
  allDoneText,
}: {
  missing: MissingValue[];
  done: FilledValue[];
  nextHref: string;
  valueError: (value: string) => string | undefined;
  /** Saves every filled row in one request. */
  save: (rows: { sourceId: string; value: string }[]) => Promise<ActionResult<unknown>>;
  updateEntry: (id: string, value: string) => Promise<ActionResult<unknown>>;
  /** Shown when nothing is missing. */
  allDoneText: string;
}) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isPending, startTransition] = useTransition();

  const withLastMonth = missing.filter((m) => m.lastMonth !== undefined);

  function setValue(id: string, value: string) {
    setValues((prev) => ({ ...prev, [id]: value }));
    setErrors(({ [id]: _, ...rest }) => rest);
  }

  /** Every empty input with a last-month value takes it; typed values stay. */
  function sameForAll() {
    setValues((prev) => {
      const next = { ...prev };
      for (const m of withLastMonth) {
        if (!next[m.id]?.trim() && m.lastMonth !== undefined) next[m.id] = asInput(m.lastMonth);
      }
      return next;
    });
    setErrors({});
  }

  function submit() {
    const filled = missing.filter((m) => values[m.id]?.trim());
    if (filled.length === 0) {
      router.push(nextHref);
      return;
    }
    const newErrors: Record<string, string> = {};
    for (const m of filled) {
      const error = valueError(values[m.id] ?? "");
      if (error) newErrors[m.id] = error;
    }
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }
    startTransition(async () => {
      try {
        await unwrap(
          save(filled.map((m) => ({ sourceId: m.id, value: (values[m.id] ?? "").trim() })))
        );
        toast.success("Saved");
        setValues({});
        router.push(nextHref);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  return (
    <>
      {missing.length === 0 ? (
        <p className="text-sm text-(--text-secondary)">{allDoneText}</p>
      ) : (
        <section className="flex flex-col gap-3">
          {withLastMonth.length > 0 && (
            <button
              type="button"
              onClick={sameForAll}
              className="self-end text-sm text-(--text-secondary) hover:text-(--text)"
            >
              Same as last month for all
            </button>
          )}
          <ul className="flex flex-col gap-2">
            {missing.map((m) => (
              <li key={m.id} className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-(--text)">{m.name}</p>
                    {m.detail && <p className="text-xs text-(--text-muted)">{m.detail}</p>}
                  </div>
                  {m.currency && (
                    <span className="w-10 shrink-0 text-center text-xs text-(--text-muted)">
                      {m.currency}
                    </span>
                  )}
                  <div className="w-28 shrink-0">
                    <TextInput
                      value={values[m.id] ?? ""}
                      onChange={(v) => setValue(m.id, v)}
                      placeholder={m.lastMonth !== undefined ? formatAmount(m.lastMonth) : "Amount"}
                      name={m.name}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      m.lastMonth !== undefined && setValue(m.id, asInput(m.lastMonth))
                    }
                    disabled={m.lastMonth === undefined}
                    aria-label={`Same as last month for ${m.name}`}
                    className="w-14 shrink-0 rounded-control px-1 py-1.5 text-xs text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text) disabled:invisible"
                  >
                    Same
                  </button>
                </div>
                {errors[m.id] && <p className="pl-1 text-xs text-(--error)">{errors[m.id]}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {done.length > 0 && (
        <details className={cn(cardClass("panel"), "group gap-0")}>
          <summary className="flex cursor-pointer list-none items-center gap-2 text-sm text-(--text-secondary)">
            <CaretRightIcon size={14} className="transition-transform group-open:rotate-90" />
            Done ({done.length})
          </summary>
          <ul className="mt-3 flex flex-col gap-2">
            {done.flatMap((d) =>
              d.entries.map((entry, i) => (
                <li key={entry.id} className="flex items-center gap-2">
                  <p className="min-w-0 flex-1 truncate text-sm text-(--text)">
                    {d.name}
                    {d.entries.length > 1 && (
                      <span className="text-(--text-muted)"> · entry {i + 1}</span>
                    )}
                  </p>
                  {d.currency && (
                    <span className="w-10 shrink-0 text-center text-xs text-(--text-muted)">
                      {d.currency}
                    </span>
                  )}
                  <div className="w-28 shrink-0">
                    <FilledEntryInput
                      initial={asInput(entry.value)}
                      label={d.name}
                      valueError={valueError}
                      onSave={(value) => updateEntry(entry.id, value)}
                    />
                  </div>
                  <span className="w-14 shrink-0" />
                </li>
              ))
            )}
          </ul>
        </details>
      )}

      <div className="flex items-center justify-end gap-2">
        <Button variant="ghost" onClick={() => router.push(nextHref)} disabled={isPending}>
          Skip
        </Button>
        <Button onClick={submit} disabled={isPending}>
          {isPending ? "Saving…" : "Next"}
        </Button>
      </div>
    </>
  );
}

/** A value already saved this month: corrected in place, saved on blur or Enter. */
function FilledEntryInput({
  initial,
  label,
  valueError,
  onSave,
}: {
  initial: string;
  label: string;
  valueError: (value: string) => string | undefined;
  onSave: (value: string) => Promise<ActionResult<unknown>>;
}) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState(initial);

  async function commit() {
    const trimmed = value.trim();
    if (trimmed === saved) return;
    const error = valueError(trimmed);
    if (error) {
      toast.error(error);
      setValue(saved);
      return;
    }
    try {
      await unwrap(onSave(trimmed));
      setSaved(trimmed);
      toast.success("Corrected");
      router.refresh();
    } catch (err) {
      setValue(saved);
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    }
  }

  return (
    <TextInput
      value={value}
      onChange={setValue}
      onBlur={() => void commit()}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setValue(saved);
      }}
      name={label}
    />
  );
}
