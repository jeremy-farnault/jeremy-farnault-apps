"use client";

import { setFlows } from "@/lib/actions";
import { ASSET_SOURCE_COLORS, FALLBACK_COLOR } from "@/lib/constants";
import type { PastFlowsTable as Table } from "@/lib/performance";
import { unwrap } from "@jf/auth/action";
import { CaretRightIcon } from "@phosphor-icons/react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

function shortMonth(month: string): string {
  return new Date(`${month}-01`).toLocaleDateString("en-US", { month: "short", year: "2-digit" });
}

const cellKey = (sourceId: string, month: string) => `${sourceId}:${month}`;

function savedValues(table: Table): Record<string, string> {
  return Object.fromEntries(
    table.rows.flatMap((row) =>
      row.cells.map((cell) => [
        cellKey(row.id, cell.month),
        cell.flow === null ? "" : String(cell.flow),
      ])
    )
  );
}

function isValid(input: string): boolean {
  return input.trim() === "" || Number.isFinite(Number(input.trim()));
}

/** A cell as a comparable value: "50.00" and "50" are the same flow, blank stays blank. */
function normalize(input: string): string {
  const value = input.trim();
  return value !== "" && isValid(value) ? String(Number(value)) : value;
}

/**
 * Past flows: every investable source against every past month, in the source's currency, to
 * fill a year of flows from statements in one sitting. Blank is missing, 0 is a recorded zero;
 * a month without a value is disabled. Changed cells are saved together, all or none.
 */
export function PastFlowsTable({ table }: { table: Table }) {
  const saved = savedValues(table);
  // Not reset by a save: once the saved flows come back, the drafts match them again.
  const [drafts, setDrafts] = useState(saved);
  const [isPending, startTransition] = useTransition();

  if (table.rows.length === 0) return null;

  const changed = Object.keys(drafts).filter(
    (key) => normalize(drafts[key] ?? "") !== (saved[key] ?? "")
  );
  const invalid = changed.filter((key) => !isValid(drafts[key] ?? ""));

  function save() {
    if (changed.length === 0 || invalid.length > 0 || isPending) return;
    const changes = changed.map((key) => {
      const [sourceId = "", month = ""] = key.split(/:(?=\d{4}-\d{2}$)/);
      return { sourceId, month, amount: (drafts[key] ?? "").trim() };
    });
    startTransition(async () => {
      try {
        await unwrap(setFlows(changes));
        toast.success(`${changes.length} ${changes.length === 1 ? "flow" : "flows"} saved`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  return (
    <details className="group flex flex-col gap-3 rounded-[22px] bg-(--surface-150) surface-blur p-5">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-(--text-secondary) hover:text-(--text)">
        <CaretRightIcon size={14} className="shrink-0 transition-transform group-open:rotate-90" />
        Past flows
      </summary>
      <div className="flex flex-col gap-3 pt-3">
        <p className="text-xs text-(--text-subtle)">
          Net money in (+) or out (−) of each source per month, in its currency, from your broker
          and pension statements. Blank is missing, 0 means nothing moved. This month's flow is on
          Allocation.
        </p>
        <div className="max-w-full overflow-x-auto">
          <table className="border-separate border-spacing-x-1 border-spacing-y-1 text-sm">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 bg-(--surface-150)" />
                {table.months.map((month) => (
                  <th
                    key={month}
                    className="px-1 text-right text-xs font-medium whitespace-nowrap text-(--text-secondary)"
                  >
                    {shortMonth(month)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, index) => {
                const color =
                  row.color ??
                  ASSET_SOURCE_COLORS[index % ASSET_SOURCE_COLORS.length] ??
                  FALLBACK_COLOR;
                return (
                  <tr key={row.id}>
                    <th
                      scope="row"
                      className="sticky left-0 z-10 bg-(--surface-150) pr-2 text-left font-normal"
                    >
                      <span className="flex max-w-36 items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: color }}
                        />
                        <span className="truncate text-(--text)">{row.name}</span>
                        <span className="shrink-0 text-xs text-(--text-muted)">{row.currency}</span>
                      </span>
                    </th>
                    {row.cells.map((cell) => {
                      const key = cellKey(row.id, cell.month);
                      const draft = drafts[key] ?? "";
                      if (!cell.hasValue) {
                        return (
                          <td key={key} className="text-center text-xs text-(--text-subtle)">
                            —
                          </td>
                        );
                      }
                      return (
                        <td key={key}>
                          <input
                            value={draft}
                            onChange={(e) => setDrafts({ ...drafts, [key]: e.target.value })}
                            onKeyDown={(e) => e.key === "Enter" && save()}
                            inputMode="decimal"
                            aria-label={`${row.name}, ${shortMonth(cell.month)}`}
                            disabled={isPending}
                            className={`h-8 w-20 rounded-[8px] border bg-(--surface-100) px-2 text-right text-sm text-(--text) outline-none focus:border-(--primary) ${
                              isValid(draft) ? "border-transparent" : "border-red-500"
                            } ${normalize(draft) !== (saved[key] ?? "") ? "font-semibold" : ""}`}
                          />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-end gap-3">
          {invalid.length > 0 && (
            <span className="text-xs text-red-500">
              {invalid.length} {invalid.length === 1 ? "cell isn't" : "cells aren't"} a number
            </span>
          )}
          {changed.length > 0 && (
            <button
              type="button"
              onClick={() => setDrafts(saved)}
              disabled={isPending}
              className="h-9 px-4 rounded-[10px] text-sm font-medium text-(--text-secondary) hover:bg-(--surface-200)"
            >
              Reset
            </button>
          )}
          <button
            type="button"
            onClick={save}
            disabled={changed.length === 0 || invalid.length > 0 || isPending}
            className="h-9 px-4 rounded-[10px] text-sm font-medium bg-(--primary) text-(--text-on-strong-hue) disabled:opacity-50"
          >
            {isPending
              ? "Saving…"
              : changed.length === 0
                ? "Save"
                : `Save ${changed.length} ${changed.length === 1 ? "change" : "changes"}`}
          </button>
        </div>
      </div>
    </details>
  );
}
