"use client";

import type { TagRow } from "@/lib/queries";
import {
  COLOR_PALETTE,
  FilterPill,
  FilterSelect,
  SearchInput,
  Toolbar,
  ToolbarButton,
  cn,
} from "@jf/ui";
import { CheckIcon, PaletteIcon, TagIcon, TagSimpleIcon } from "@phosphor-icons/react";
import * as Popover from "@radix-ui/react-popover";

export type DeadlineBucket = "overdue" | "due-soon" | "has-date" | "none";

const DEADLINE_LABELS: Record<DeadlineBucket, string> = {
  overdue: "Overdue",
  "due-soon": "Due soon",
  "has-date": "Has a date",
  none: "No date",
};

const ANY = "any";
const DEADLINE_OPTIONS = [
  { value: ANY, label: "Any deadline" },
  ...(Object.keys(DEADLINE_LABELS) as DeadlineBucket[]).map((bucket) => ({
    value: bucket,
    label: DEADLINE_LABELS[bucket],
  })),
];

const popoverContentClass = cn(
  "z-50 flex flex-col gap-2 rounded-[14px] bg-(--card) p-3",
  "shadow-(--shadow-modal) outline-none"
);

export function BoardToolbar({
  searchKey,
  onSearchChange,
  allTags,
  filterTagIds,
  onToggleTag,
  deadlineBucket,
  onDeadlineChange,
  filterColor,
  onColorChange,
  hasActiveFilters,
  onClear,
  onManageTags,
}: {
  searchKey: number;
  onSearchChange: (value: string) => void;
  allTags: TagRow[];
  filterTagIds: string[];
  onToggleTag: (tagId: string) => void;
  deadlineBucket: DeadlineBucket | null;
  onDeadlineChange: (bucket: DeadlineBucket | null) => void;
  filterColor: string | null;
  onColorChange: (color: string | null) => void;
  hasActiveFilters: boolean;
  onClear: () => void;
  onManageTags: () => void;
}) {
  const selectedColor = COLOR_PALETTE.find((c) => c.value === filterColor);

  return (
    <Toolbar
      className="mb-0 px-4 pt-4"
      search={
        <SearchInput
          key={searchKey}
          placeholder="Search cards…"
          onDebouncedChange={onSearchChange}
        />
      }
      inlineFilters
      filters={
        <>
          <FilterSelect
            label="Deadline"
            value={deadlineBucket ?? ANY}
            onValueChange={(v) => onDeadlineChange(v === ANY ? null : (v as DeadlineBucket))}
            options={DEADLINE_OPTIONS}
            active={deadlineBucket !== null}
          />

          {/* Tag filter */}
          <Popover.Root>
            <Popover.Trigger asChild>
              <FilterPill active={filterTagIds.length > 0}>
                <TagIcon size={16} />
                Tags
                {filterTagIds.length > 0 && <Count>{filterTagIds.length}</Count>}
              </FilterPill>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content
                align="start"
                sideOffset={4}
                className={cn(popoverContentClass, "max-w-[280px]")}
              >
                {allTags.length === 0 ? (
                  <span className="px-1 text-xs text-(--text-muted)">No tags yet.</span>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {allTags.map((tag) => {
                      const on = filterTagIds.includes(tag.id);
                      return (
                        <button
                          key={tag.id}
                          type="button"
                          onClick={() => onToggleTag(tag.id)}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs",
                            on
                              ? "border-(--blue-600) text-(--text)"
                              : "border-(--border-strong) text-(--text-secondary) hover:border-(--text-subtle)"
                          )}
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: tag.color }}
                            aria-hidden
                          />
                          {tag.name}
                          {on && <CheckIcon size={11} weight="bold" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>

          {/* Colour filter */}
          <Popover.Root>
            <Popover.Trigger asChild>
              <FilterPill active={filterColor !== null}>
                {filterColor ? (
                  <span
                    className="h-3.5 w-3.5 rounded-full"
                    style={{ backgroundColor: filterColor }}
                    aria-hidden
                  />
                ) : (
                  <PaletteIcon size={16} />
                )}
                {selectedColor?.label ?? "Colour"}
              </FilterPill>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content
                align="start"
                sideOffset={4}
                className={cn(popoverContentClass, "w-[220px]")}
              >
                <div className="flex flex-wrap gap-2">
                  {COLOR_PALETTE.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      title={c.label}
                      onClick={() => onColorChange(c.value)}
                      className="h-6 w-6 shrink-0 rounded-full"
                      style={{
                        backgroundColor: c.value,
                        outline: filterColor === c.value ? "2px solid var(--text)" : "none",
                        outlineOffset: 2,
                      }}
                    />
                  ))}
                </div>
                {filterColor && (
                  <button
                    type="button"
                    onClick={() => onColorChange(null)}
                    className="self-start text-xs text-(--text-muted) hover:text-(--text)"
                  >
                    Any colour
                  </button>
                )}
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        </>
      }
      onClear={hasActiveFilters ? onClear : undefined}
      actions={<ToolbarButton icon={TagSimpleIcon} label="Manage tags" onClick={onManageTags} />}
    />
  );
}

function Count({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-(--blue-600) px-1 text-[10px] font-semibold text-(--text-on-strong-hue)">
      {children}
    </span>
  );
}
