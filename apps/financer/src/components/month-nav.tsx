"use client";

import { addMonths, formatMonth } from "@jf/ui/dates";
import { ArrowLeftIcon, ArrowRightIcon } from "@phosphor-icons/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

interface MonthNavProps {
  month: string; // YYYY-MM
}

export function MonthNav({ month }: MonthNavProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function navigate(delta: number) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("month", addMonths(month, delta));
    router.replace(`${pathname}?${params.toString()}`);
  }

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-(--surface-150) text-(--text-secondary) hover:bg-(--surface-200) transition-colors"
        aria-label="Previous month"
      >
        <ArrowLeftIcon size={16} />
      </button>
      <span className="text-sm font-medium text-(--text) min-w-[120px] text-center">
        {formatMonth(month)}
      </span>
      <button
        type="button"
        onClick={() => navigate(1)}
        className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-(--surface-150) text-(--text-secondary) hover:bg-(--surface-200) transition-colors"
        aria-label="Next month"
      >
        <ArrowRightIcon size={16} />
      </button>
    </div>
  );
}
