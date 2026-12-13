"use client";

import { errorMessage, unwrap } from "@jf/auth/action";
import { toast } from "sonner";
/**
 * CalendarDrillDown — hierarchical year → month → day scope picker.
 * Self-contained (owns trigger + popover + Server Action calls).
 * Candidate for promotion to @jf/ui.
 */

import {
  getCalendarDaysAction,
  getCalendarMonthsAction,
  getCalendarYearsAction,
} from "@/lib/actions";
import type { CalendarScope, FilterParams } from "@/lib/queries";
import { cn } from "@jf/ui";
import { CalendarIcon, CaretLeftIcon, CaretRightIcon, XIcon } from "@phosphor-icons/react";
import * as Popover from "@radix-ui/react-popover";
import { useEffect, useRef, useState } from "react";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

type YearRow = { year: number; count: number };
type MonthRow = { month: number; count: number };
type DayRow = { day: number; count: number };
type Level = "years" | "months" | "days";

type Props = {
  scope: CalendarScope | null;
  onScopeChange: (scope: CalendarScope | null) => void;
  filters: Pick<FilterParams, "categories" | "rating">;
};

export function CalendarDrillDown({ scope, onScopeChange, filters }: Props) {
  const [open, setOpen] = useState(false);
  const [level, setLevel] = useState<Level>("years");
  const [years, setYears] = useState<YearRow[]>([]);
  const [months, setMonths] = useState<MonthRow[]>([]);
  const [days, setDays] = useState<DayRow[]>([]);
  const [drilledYear, setDrilledYear] = useState<number | null>(null);
  const [drilledMonth, setDrilledMonth] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);

  // Track filters in a ref so the open-handler can read latest values.
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  // Reset loaded data when filter changes so counts stay accurate.
  // biome-ignore lint/correctness/useExhaustiveDependencies: deps are triggers, not values used inside
  useEffect(() => {
    setYears([]);
    setMonths([]);
    setDays([]);
    setLevel("years");
  }, [filters.categories, filters.rating]);

  async function loadYears() {
    setLoading(true);
    try {
      const rows = await unwrap(getCalendarYearsAction(filtersRef.current));
      setYears(rows);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (nextOpen && years.length === 0) {
      await loadYears();
    }
    if (nextOpen) setLevel("years");
  }

  async function drillIntoYear(year: number) {
    setDrilledYear(year);
    setDrilledMonth(null);
    setLevel("months");
    setLoading(true);
    try {
      const rows = await unwrap(getCalendarMonthsAction(year, filtersRef.current));
      setMonths(rows);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function drillIntoMonth(month: number) {
    if (drilledYear === null) return;
    setDrilledMonth(month);
    setLevel("days");
    setLoading(true);
    try {
      const rows = await unwrap(getCalendarDaysAction(drilledYear, month, filtersRef.current));
      setDays(rows);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  function applyYear(year: number) {
    onScopeChange({ year });
    setOpen(false);
  }

  function applyMonth(month: number) {
    if (drilledYear === null) return;
    onScopeChange({ year: drilledYear, month });
    setOpen(false);
  }

  function applyDay(day: number) {
    if (drilledYear === null || drilledMonth === null) return;
    onScopeChange({ year: drilledYear, month: drilledMonth, day });
    setOpen(false);
  }

  function backToYears() {
    setLevel("years");
  }

  function backToMonths() {
    setLevel("months");
  }

  // ── Render helpers ───────────────────────────────────────────────────────

  function renderHeader() {
    if (level === "months" && drilledYear !== null) {
      return (
        <button
          type="button"
          onClick={backToYears}
          className="flex items-center gap-1.5 w-full px-3 py-2 text-sm text-(--text-secondary)
                     hover:text-(--text) transition-colors rounded-[14px]
                     hover:bg-(--surface-150)"
        >
          <CaretLeftIcon size={13} />
          {drilledYear}
        </button>
      );
    }
    if (level === "days" && drilledYear !== null && drilledMonth !== null) {
      return (
        <button
          type="button"
          onClick={backToMonths}
          className="flex items-center gap-1.5 w-full px-3 py-2 text-sm text-(--text-secondary)
                     hover:text-(--text) transition-colors rounded-[14px]
                     hover:bg-(--surface-150)"
        >
          <CaretLeftIcon size={13} />
          {MONTH_NAMES[drilledMonth - 1]} {drilledYear}
        </button>
      );
    }
    return null;
  }

  function renderRows() {
    if (loading) {
      return <p className="px-3 py-4 text-sm text-(--text-subtle) text-center">Loading…</p>;
    }

    if (level === "years") {
      if (years.length === 0) {
        return (
          <p className="px-3 py-4 text-sm text-(--text-subtle) text-center">No entries yet.</p>
        );
      }
      return years.map((row) => (
        <div key={row.year} className="flex items-center">
          <button
            type="button"
            onClick={() => applyYear(row.year)}
            className="flex-1 flex items-center justify-between px-3 py-2 text-sm rounded-l-[14px]
                       hover:bg-(--surface-150) transition-colors text-left"
          >
            <span className="font-medium">{row.year}</span>
            <span className="text-(--text-subtle) text-xs">{row.count}</span>
          </button>
          <button
            type="button"
            onClick={() => drillIntoYear(row.year)}
            className="flex items-center justify-center w-8 h-9 rounded-r-[14px]
                       hover:bg-(--surface-150) transition-colors text-(--text-subtle)
                       hover:text-(--text-secondary)"
            aria-label={`Show months for ${row.year}`}
          >
            <CaretRightIcon size={13} />
          </button>
        </div>
      ));
    }

    if (level === "months") {
      return months.map((row) => (
        <div key={row.month} className="flex items-center">
          <button
            type="button"
            onClick={() => applyMonth(row.month)}
            className="flex-1 flex items-center justify-between px-3 py-2 text-sm rounded-l-[14px]
                       hover:bg-(--surface-150) transition-colors text-left"
          >
            <span>{MONTH_NAMES[row.month - 1]}</span>
            <span className="text-(--text-subtle) text-xs">{row.count}</span>
          </button>
          <button
            type="button"
            onClick={() => drillIntoMonth(row.month)}
            className="flex items-center justify-center w-8 h-9 rounded-r-[14px]
                       hover:bg-(--surface-150) transition-colors text-(--text-subtle)
                       hover:text-(--text-secondary)"
            aria-label={`Show days for ${MONTH_NAMES[row.month - 1]}`}
          >
            <CaretRightIcon size={13} />
          </button>
        </div>
      ));
    }

    if (level === "days") {
      return days.map((row) => (
        <button
          key={row.day}
          type="button"
          onClick={() => applyDay(row.day)}
          className="flex w-full items-center justify-between px-3 py-2 text-sm rounded-[14px]
                     hover:bg-(--surface-150) transition-colors text-left"
        >
          <span>{row.day}</span>
          <span className="text-(--text-subtle) text-xs">{row.count}</span>
        </button>
      ));
    }

    return null;
  }

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className={cn(
            "flex h-11 w-11 items-center justify-center rounded-[10px] transition-colors",
            scope
              ? "bg-(--surface-200) text-(--teal-400)"
              : "bg-(--surface-150) text-(--text-secondary) hover:bg-(--surface-200)"
          )}
          aria-label="Filter by date"
        >
          <CalendarIcon size={18} weight={scope ? "fill" : "regular"} />
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          className="z-50 min-w-[220px] rounded-[22px] bg-(--card) p-2
                     shadow-[0_25px_36px_0_rgba(0,0,0,0.25)]
                     animate-[overlay-in_0.3s_ease-in-out] outline-none"
        >
          {renderHeader()}
          <div className="flex flex-col">{renderRows()}</div>
          {scope && (
            <div className="mt-1 pt-1 border-t border-(--surface-150)">
              <button
                type="button"
                onClick={() => {
                  onScopeChange(null);
                  setOpen(false);
                }}
                className="flex items-center gap-1.5 w-full px-3 py-2 text-sm text-(--text-muted)
                           hover:text-(--text) transition-colors rounded-[14px]
                           hover:bg-(--surface-150)"
              >
                <XIcon size={13} />
                Clear date filter
              </button>
            </div>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
