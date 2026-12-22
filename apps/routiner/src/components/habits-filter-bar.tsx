"use client";

import type { SortOption } from "@/lib/queries";
import {
  DatePicker,
  FilterPopover,
  SearchInput,
  Toolbar,
  ToolbarButton,
  ToolbarGroup,
  toolbarButtonClass,
} from "@jf/ui";
import { ArchiveIcon, CalendarBlankIcon, ChartLineIcon, GridFourIcon } from "@phosphor-icons/react";
import Link from "next/link";

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "createdAt", label: "Date created" },
  { value: "name", label: "Name A–Z" },
  { value: "lastLogged", label: "Last logged" },
];

const dayLabel = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** "12 Nov – 11 Dec", from two `YYYY-MM-DD` dates. */
function rangeLabel({ from, to }: { from: string; to: string }): string {
  return `${dayLabel.format(new Date(from))} – ${dayLabel.format(new Date(to))}`;
}

type Props = {
  sort: SortOption;
  onSearch: (query: string) => void;
  onSortChange: (sort: SortOption) => void;
  viewMode: "heatmap" | "chart";
  onViewModeChange: (mode: "heatmap" | "chart") => void;
  dateRange: { from: string; to: string };
  onDateRangeChange: (range: { from: string; to: string }) => void;
};

export function HabitsFilterBar({
  sort,
  onSearch,
  onSortChange,
  viewMode,
  onViewModeChange,
  dateRange,
  onDateRangeChange,
}: Props) {
  return (
    <Toolbar
      search={<SearchInput placeholder="Search habits…" onDebouncedChange={onSearch} />}
      sort={{ value: sort, onValueChange: onSortChange, options: SORT_OPTIONS }}
      inlineFilters
      {...(viewMode === "chart" && {
        filters: (
          <FilterPopover
            icon={<CalendarBlankIcon size={16} />}
            label={rangeLabel(dateRange)}
            className="w-[300px]"
          >
            <div className="flex flex-col gap-1">
              <span className="text-xs text-(--text-muted)">From</span>
              <DatePicker
                value={dateRange.from}
                onChange={(from) => onDateRangeChange({ ...dateRange, from })}
                placeholder="Start date"
              />
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-(--text-muted)">To</span>
              <DatePicker
                value={dateRange.to}
                onChange={(to) => onDateRangeChange({ ...dateRange, to })}
                placeholder="End date"
              />
            </div>
          </FilterPopover>
        ),
      })}
      actions={
        <>
          <Link
            href="/archive"
            title="Archive"
            aria-label="Archive"
            className={toolbarButtonClass()}
          >
            <ArchiveIcon size={20} />
          </Link>
          <ToolbarGroup label="View">
            <ToolbarButton
              grouped
              icon={GridFourIcon}
              label="Grid view"
              pressed={viewMode === "heatmap"}
              onClick={() => onViewModeChange("heatmap")}
            />
            <ToolbarButton
              grouped
              icon={ChartLineIcon}
              label="Chart view"
              pressed={viewMode === "chart"}
              onClick={() => onViewModeChange("chart")}
            />
          </ToolbarGroup>
        </>
      }
    />
  );
}
