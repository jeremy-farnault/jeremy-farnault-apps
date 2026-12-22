"use client";

import { HabitChart } from "@/components/habit-chart";
import { HabitHeatmap } from "@/components/habit-heatmap";
import type { Habit, HabitLog } from "@/lib/queries";
import { CardActionButton, CardActions } from "@jf/ui";
import { today } from "@jf/ui/dates";
import { ArchiveIcon, CheckCircleIcon, PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react";
import { useState } from "react";

type Props = {
  habit: Habit;
  logs: HabitLog[];
  viewMode: "heatmap" | "chart";
  dateRange: { from: string; to: string };
  onLog: (date: string, existingLog?: HabitLog) => void;
  onEdit: () => void;
  onArchive: (id: string) => void;
  onDelete: (id: string) => void;
};

export function HabitCard({
  habit,
  logs,
  viewMode,
  dateRange,
  onLog,
  onEdit,
  onArchive,
  onDelete,
}: Props) {
  const [measured, setMeasured] = useState(false);
  const todayDay = today();
  const todayLog = logs.find((l) => l.date === todayDay);
  const hasLogToday = !!todayLog;
  const heatmapLogs = logs.map((l) => ({ date: l.date, value: l.value }));

  return (
    <div className="group relative card-raised rounded-card border border-(--border) bg-(--lift-150) surface-blur p-4">
      {!measured && viewMode === "heatmap" && (
        <div className="absolute inset-0 animate-pulse rounded-card bg-(--muted)" />
      )}
      <div className={`flex flex-col gap-3 ${measured || viewMode === "chart" ? "" : "invisible"}`}>
        {viewMode === "chart" ? (
          <HabitChart
            logs={logs}
            type={habit.type}
            color={habit.color}
            from={dateRange.from}
            to={dateRange.to}
          />
        ) : (
          <HabitHeatmap
            logs={heatmapLogs}
            startDate={habit.startDate}
            type={habit.type}
            color={habit.color}
            onDayClick={(date) => {
              const existingLog = logs.find((l) => l.date === date);
              onLog(date, existingLog);
            }}
            onMeasured={() => setMeasured(true)}
          />
        )}

        <div className="flex items-center justify-between gap-2">
          <span className="text-base font-semibold text-(--text) truncate">{habit.name}</span>

          <CardActions className="flex items-center gap-0.5 shrink-0">
            <CardActionButton
              label={hasLogToday ? "Edit today's log" : "Log today"}
              tooltip={hasLogToday ? "Edit today's log" : "Log today"}
              className="flex h-8 w-8 items-center justify-center rounded-control text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text)"
              icon={<CheckCircleIcon size={18} weight={hasLogToday ? "fill" : "regular"} />}
              onClick={() => onLog(todayDay, todayLog)}
            />
            <CardActionButton
              label="Edit habit"
              tooltip="Edit"
              className="flex h-8 w-8 items-center justify-center rounded-control text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text)"
              icon={<PencilSimpleIcon size={18} />}
              onClick={onEdit}
            />
            <CardActionButton
              label="Archive habit"
              tooltip="Archive"
              className="flex h-8 w-8 items-center justify-center rounded-control text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text)"
              icon={<ArchiveIcon size={18} />}
              onClick={() => onArchive(habit.id)}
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
    </div>
  );
}
