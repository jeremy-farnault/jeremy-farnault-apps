"use client";

import { RATINGS } from "@/lib/entry-input";
import type { CalendarScope, EntryCategory, FilterParams, SortOption } from "@/lib/queries";
import { FilterChip, FilterSelect, SearchInput, Toolbar } from "@jf/ui";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarBreadcrumb } from "./calendar-breadcrumb";
import { CalendarDrillDown } from "./calendar-drill-down";

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "date-desc", label: "Date (newest first)" },
  { value: "date-asc", label: "Date (oldest first)" },
  { value: "title-asc", label: "Title A–Z" },
  { value: "category", label: "Category" },
  { value: "rating-desc", label: "Rating (highest first)" },
];

const CATEGORY_OPTIONS: EntryCategory[] = ["Movie", "TV Show", "Book", "Game", "Manga"];

const ANY = "any";
const RATING_OPTIONS = [
  { value: ANY, label: "Any rating" },
  ...RATINGS.map((r) => ({ value: String(r), label: String(r) })),
];

type Props = {
  filters: FilterParams;
  onSearch?: (query: string) => void;
  onSearchImmediate?: (query: string) => void;
};

export function FilterBar({ filters, onSearch, onSearchImmediate }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function update(
    changes: Partial<{
      sort: SortOption;
      categories: EntryCategory[];
      rating: number | null;
      calendarScope: CalendarScope | null;
    }>
  ) {
    const params = new URLSearchParams(searchParams.toString());

    if (changes.sort !== undefined) {
      if (changes.sort === "date-desc") params.delete("sort");
      else params.set("sort", changes.sort);
    }

    if (changes.categories !== undefined) {
      params.delete("category");
      for (const c of changes.categories) params.append("category", c);
    }

    if (changes.rating !== undefined) {
      if (changes.rating === null) params.delete("rating");
      else params.set("rating", String(changes.rating));
    }

    if ("calendarScope" in changes) {
      params.delete("year");
      params.delete("month");
      params.delete("day");
      const s = changes.calendarScope;
      if (s !== null && s !== undefined) {
        params.set("year", String(s.year));
        if (s.month !== undefined) params.set("month", String(s.month));
        if (s.day !== undefined) params.set("day", String(s.day));
      }
    }

    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname);
  }

  function toggleCategory(cat: EntryCategory) {
    const next = filters.categories.includes(cat)
      ? filters.categories.filter((c) => c !== cat)
      : [...filters.categories, cat];
    update({ categories: next });
  }

  const isDefault =
    filters.sort === "date-desc" &&
    filters.categories.length === 0 &&
    filters.rating === null &&
    filters.calendarScope === null;

  return (
    <Toolbar
      {...(onSearch && {
        search: (
          <SearchInput
            placeholder="Search entries…"
            onDebouncedChange={onSearch}
            {...(onSearchImmediate && { onImmediateChange: onSearchImmediate })}
          />
        ),
      })}
      sort={{
        value: filters.sort,
        onValueChange: (sort) => update({ sort }),
        options: SORT_OPTIONS,
      }}
      filters={
        <>
          {filters.calendarScope && (
            <div className="shrink-0 whitespace-nowrap px-1">
              <CalendarBreadcrumb scope={filters.calendarScope} />
            </div>
          )}
          <FilterSelect
            label="Rating"
            value={filters.rating !== null ? String(filters.rating) : ANY}
            onValueChange={(v) => update({ rating: v === ANY ? null : Number(v) })}
            options={RATING_OPTIONS}
            active={filters.rating !== null}
            display={filters.rating !== null ? `Rated ${filters.rating}` : "Rating"}
          />
          {CATEGORY_OPTIONS.map((cat) => (
            <FilterChip
              key={cat}
              selected={filters.categories.includes(cat)}
              onClick={() => toggleCategory(cat)}
            >
              {cat}
            </FilterChip>
          ))}
        </>
      }
      onClear={isDefault ? undefined : () => router.replace(pathname)}
      actions={
        <CalendarDrillDown
          scope={filters.calendarScope}
          onScopeChange={(scope) => update({ calendarScope: scope })}
          filters={{ categories: filters.categories, rating: filters.rating }}
        />
      }
    />
  );
}
