"use client";

import { ACTION_TABLE, type TimedActionState } from "@/lib/action";

function formatMMSS(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

type Props = {
  action: TimedActionState;
  // Progress, 0 to 1.
  t: number;
  onStop: () => void;
};

// The bottom panel while a timed action runs: its name, the clock, progress, and Stop.
export function ActionHud({ action, t, onStop }: Props) {
  return (
    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 w-80 rounded-card bg-(--hud-glass)/90 backdrop-blur-sm border border-(--hud-glass-strong) p-3">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-(--hud-ink)">
            {ACTION_TABLE[action.type].busyLabel}
          </p>
          <p className="text-xs text-(--hud-text-muted) tabular-nums">
            {formatMMSS(Math.round(t * action.duration))} / {formatMMSS(action.duration)}
          </p>
        </div>
        <div className="w-full h-1.5 rounded-full bg-(--hud-ink)/10">
          <div
            className="h-full rounded-full bg-(--hud-alert) transition-all duration-1000"
            style={{ width: `${t * 100}%` }}
          />
        </div>
        {action.type === "work" && (
          <p className="text-xs text-(--hud-text-muted) tabular-nums">
            ¥{Math.floor(t * action.maxStatA).toLocaleString()} earned
          </p>
        )}
        <button
          type="button"
          onClick={onStop}
          className="self-end rounded-control bg-(--hud-danger) hover:bg-(--hud-danger-hover) text-(--hud-ink) text-xs font-semibold px-4 py-1.5 transition-colors"
        >
          Stop
        </button>
      </div>
    </div>
  );
}
