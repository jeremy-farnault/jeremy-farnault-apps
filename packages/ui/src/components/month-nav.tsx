"use client";

import { ArrowLeftIcon, ArrowRightIcon } from "@phosphor-icons/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { addMonths, formatMonth } from "../lib/dates";
import { cn } from "../lib/utils";
import { iconButtonClass } from "./icon-button-class";

interface MonthNavProps {
  /** The month shown, "YYYY-MM". */
  month: string;
  /** This month, "YYYY-MM": adds a "Today" button that jumps back to it. */
  currentMonth?: string;
}

const ARROW = iconButtonClass({ size: "md", variant: "soft" });

/** Previous / next month, kept in the URL's `?month=` so the server renders that month. */
export function MonthNav({ month, currentMonth }: MonthNavProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function goTo(target: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("month", target);
    router.replace(`${pathname}?${params.toString()}`);
  }

  const isCurrentMonth = month === currentMonth;

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={() => goTo(addMonths(month, -1))}
        aria-label="Previous month"
        className={ARROW}
      >
        <ArrowLeftIcon size={16} />
      </button>
      <span className="min-w-[120px] text-center text-sm font-medium text-(--text)">
        {formatMonth(month)}
      </span>
      <button
        type="button"
        onClick={() => goTo(addMonths(month, 1))}
        aria-label="Next month"
        className={ARROW}
      >
        <ArrowRightIcon size={16} />
      </button>
      {currentMonth && (
        <button
          type="button"
          onClick={() => goTo(currentMonth)}
          disabled={isCurrentMonth}
          aria-label="Go to current month"
          className={cn(
            "rounded-control px-3 py-2 text-sm font-medium transition-colors",
            isCurrentMonth
              ? "cursor-default text-(--text-subtle)"
              : "text-(--text-secondary) hover:bg-(--surface-150)"
          )}
        >
          Today
        </button>
      )}
    </div>
  );
}
