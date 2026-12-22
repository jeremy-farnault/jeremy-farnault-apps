"use client";

import { HabitHeatmap } from "@/components/habit-heatmap";
import type { Habit, HabitLog } from "@/lib/queries";
import { CardActionButton, CardActions } from "@jf/ui";
import { ArrowCounterClockwiseIcon, TrashIcon } from "@phosphor-icons/react";

type Props = {
  habit: Habit;
  logs: HabitLog[];
  onUnarchive: (id: string) => void;
  onDelete: (id: string) => void;
};

export function ArchivedHabitCard({ habit, logs, onUnarchive, onDelete }: Props) {
  const heatmapLogs = logs.map((l) => ({ date: l.date, value: l.value }));

  return (
    <div className="group card-raised flex flex-col gap-3 rounded-card border border-(--border) bg-(--lift-150) surface-blur p-4">
      <HabitHeatmap
        logs={heatmapLogs}
        startDate={habit.startDate}
        type={habit.type}
        color={habit.color}
      />

      <div className="flex items-center justify-between gap-2">
        <span className="text-base font-semibold text-(--text) truncate">{habit.name}</span>

        <CardActions className="flex items-center gap-0.5 shrink-0">
          <CardActionButton
            label="Unarchive habit"
            tooltip="Unarchive"
            className="flex h-8 w-8 items-center justify-center rounded-control text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text)"
            icon={<ArrowCounterClockwiseIcon size={18} />}
            onClick={() => onUnarchive(habit.id)}
          />
          <CardActionButton
            label="Delete habit"
            tooltip="Delete"
            className="flex h-8 w-8 items-center justify-center rounded-control text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text)"
            icon={<TrashIcon size={18} />}
            onClick={() => onDelete(habit.id)}
          />
        </CardActions>
      </div>
    </div>
  );
}
