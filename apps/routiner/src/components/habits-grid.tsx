"use client";

import { archiveHabitAction, deleteHabitAction, searchHabitsAction } from "@/lib/actions";
import type { Habit, HabitLog, SortOption } from "@/lib/queries";
import { unwrap } from "@jf/auth/action";
import { ActionModal, FloatingCTA, Grid } from "@jf/ui";
import { addDays, today } from "@jf/ui/dates";
import { ClipboardIcon, RepeatIcon } from "@phosphor-icons/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Breadcrumb } from "./breadcrumb";
import { HabitCard } from "./habit-card";
import { HabitFormModal } from "./habit-form-modal";
import { HabitsFilterBar } from "./habits-filter-bar";
import { LogHabitModal } from "./log-habit-modal";

type Props = {
  habits: Habit[];
  logs: HabitLog[];
  sort: SortOption;
};

// Insert a freshly created habit at the position matching the active sort,
// so the optimistic UI matches what a refresh from the server would show.
function insertSorted(habits: Habit[], habit: Habit, sort: SortOption): Habit[] {
  if (sort === "name") {
    const index = habits.findIndex((h) => h.name.localeCompare(habit.name) > 0);
    if (index === -1) return [...habits, habit];
    return [...habits.slice(0, index), habit, ...habits.slice(index)];
  }
  // "lastLogged" sorts logged habits first with never-logged (like a new one)
  // last; "createdAt" is newest-first. Both put a brand-new habit at an end.
  return sort === "lastLogged" ? [...habits, habit] : [habit, ...habits];
}

export function HabitsGrid({ habits: initialHabits, logs, sort }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [localHabits, setLocalHabits] = useState<Habit[]>(initialHabits);
  // Follow the server: after an edit is revalidated, new props replace the local copy (which
  // only holds optimistic changes until then).
  const [syncedHabits, setSyncedHabits] = useState(initialHabits);
  if (initialHabits !== syncedHabits) {
    setSyncedHabits(initialHabits);
    setLocalHabits(initialHabits);
  }
  const [searchResults, setSearchResults] = useState<Habit[] | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  const [viewMode, setViewMode] = useState<"heatmap" | "chart">("heatmap");
  const [dateRange, setDateRange] = useState<{ from: string; to: string }>(() => {
    const to = today();
    const from = addDays(to, -29);
    return { from, to };
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | undefined>(undefined);

  const [logModalOpen, setLogModalOpen] = useState(false);
  const [logTarget, setLogTarget] = useState<{
    habit: Habit;
    date: string;
    existingLog?: HabitLog;
  } | null>(null);

  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const logsMap = useMemo(() => {
    const map = new Map<string, HabitLog[]>();
    for (const log of logs) {
      const existing = map.get(log.habitId) ?? [];
      existing.push(log);
      map.set(log.habitId, existing);
    }
    return map;
  }, [logs]);

  function removeHabit(id: string) {
    setLocalHabits((prev) => prev.filter((h) => h.id !== id));
    setSearchResults((prev) => prev?.filter((h) => h.id !== id) ?? null);
  }

  function handleCreated(habit: Habit) {
    setLocalHabits((prev) => insertSorted(prev, habit, sort));
  }

  async function handleArchive(id: string) {
    removeHabit(id);
    await unwrap(archiveHabitAction(id));
  }

  function handleDeleteRequest(id: string) {
    setDeleteTargetId(id);
  }

  async function handleDeleteConfirm() {
    if (!deleteTargetId) return;
    setIsDeleting(true);
    const id = deleteTargetId;
    removeHabit(id);
    try {
      await unwrap(deleteHabitAction(id));
    } finally {
      setDeleteTargetId(null);
      setIsDeleting(false);
    }
  }

  async function handleSearch(query: string) {
    if (!query.trim()) {
      setIsSearching(false);
      setSearchResults(null);
      return;
    }
    setIsSearching(true);
    const results = await unwrap(searchHabitsAction(query));
    setSearchResults(results);
  }

  function handleSortChange(value: SortOption) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("sort", value);
    router.replace(`${pathname}?${params.toString()}`);
  }

  const displayedHabits = searchResults ?? localHabits;

  return (
    <div className="w-full px-4 pt-6 pb-24">
      <Breadcrumb crumbs={[]} />
      <HabitsFilterBar
        sort={sort}
        onSearch={handleSearch}
        onSortChange={handleSortChange}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        dateRange={dateRange}
        onDateRangeChange={(newRange) => {
          if (newRange.from <= newRange.to) setDateRange(newRange);
        }}
      />

      {displayedHabits.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-24 text-center text-(--text-muted)">
          <ClipboardIcon size={40} weight="thin" />
          <p className="text-sm">
            {isSearching ? "No habits match your search." : "No habits yet. Create your first one!"}
          </p>
        </div>
      ) : (
        <Grid className="sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-2">
          {displayedHabits.map((habit) => (
            <HabitCard
              key={habit.id}
              habit={habit}
              logs={logsMap.get(habit.id) ?? []}
              viewMode={viewMode}
              dateRange={dateRange}
              onLog={(date, existingLog) => {
                setLogTarget({
                  habit,
                  date,
                  ...(existingLog !== undefined ? { existingLog } : {}),
                });
                setLogModalOpen(true);
              }}
              onEdit={() => {
                setEditingHabit(habit);
                setModalOpen(true);
              }}
              onArchive={handleArchive}
              onDelete={handleDeleteRequest}
            />
          ))}
        </Grid>
      )}

      <FloatingCTA
        icon={<RepeatIcon size={22} />}
        onClick={() => {
          setEditingHabit(undefined);
          setModalOpen(true);
        }}
      />

      <HabitFormModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreated={handleCreated}
        {...(editingHabit !== undefined ? { habit: editingHabit } : {})}
      />

      {logTarget && (
        <LogHabitModal
          isOpen={logModalOpen}
          onClose={() => setLogModalOpen(false)}
          habit={logTarget.habit}
          targetDate={logTarget.date}
          {...(logTarget.existingLog !== undefined ? { existingLog: logTarget.existingLog } : {})}
        />
      )}

      <ActionModal
        isOpen={deleteTargetId !== null}
        onClose={() => setDeleteTargetId(null)}
        size="small"
        title="Delete habit?"
        paragraph="This will permanently delete the habit and all its logs."
        primaryButton={{ label: "Delete", loading: isDeleting, onClick: handleDeleteConfirm }}
        secondaryButton={{ label: "Cancel", onClick: () => setDeleteTargetId(null) }}
      />
    </div>
  );
}
