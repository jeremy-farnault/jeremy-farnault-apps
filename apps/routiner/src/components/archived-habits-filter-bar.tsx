"use client";

import type { SortOption } from "@/lib/queries";
import { SearchInput, Toolbar } from "@jf/ui";

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "createdAt", label: "Date archived" },
  { value: "name", label: "Name A–Z" },
  { value: "lastLogged", label: "Last logged" },
];

type Props = {
  sort: SortOption;
  onSearch: (query: string) => void;
  onSortChange: (sort: SortOption) => void;
};

export function ArchivedHabitsFilterBar({ sort, onSearch, onSortChange }: Props) {
  return (
    <Toolbar
      search={<SearchInput placeholder="Search archived habits…" onDebouncedChange={onSearch} />}
      sort={{ value: sort, onValueChange: onSortChange, options: SORT_OPTIONS }}
    />
  );
}
