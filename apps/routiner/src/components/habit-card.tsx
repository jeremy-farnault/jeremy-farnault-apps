"use client";

import { HabitChart } from "@/components/habit-chart";
import { HabitHeatmap } from "@/components/habit-heatmap";
import type { Habit, HabitLog } from "@/lib/queries";
import { Tooltip } from "@jf/ui";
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
    <div className="group relative card-raised rounded-[22px] border border-(--border) bg-(--surface-150) surface-blur p-4">
      {!measured && viewMode === "heatmap" && (
        <div className="absolute inset-0 animate-pulse rounded-[22px] bg-(--muted)" />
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

          <div className="flex items-center gap-0.5 shrink-0 transition-opacity duration-150 opacity-0 group-hover:opacity-100 [@media(pointer:coarse)]:opacity-100">
            <Tooltip content={hasLogToday ? "Edit today's log" : "Log today"}>
              <button
                type="button"
                onClick={() => onLog(todayDay, todayLog)}
                aria-label={hasLogToday ? "Edit today's log" : "Log today"}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text)"
              >
                <CheckCircleIcon size={18} weight={hasLogToday ? "fill" : "regular"} />
              </button>
            </Tooltip>
            <Tooltip content="Edit">
              <button
                type="button"
                onClick={onEdit}
                aria-label="Edit habit"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text)"
              >
                <PencilSimpleIcon size={18} />
              </button>
            </Tooltip>
            <Tooltip content="Archive">
              <button
                type="button"
                onClick={() => onArchive(habit.id)}
                aria-label="Archive habit"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text)"
              >
                <ArchiveIcon size={18} />
              </button>
            </Tooltip>
            <Tooltip content="Delete">
              <button
                type="button"
                onClick={() => onDelete(habit.id)}
                aria-label="Delete habit"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text)"
              >
                <TrashIcon size={18} />
              </button>
            </Tooltip>
          </div>
        </div>
      </div>
    </div>
  );
}
