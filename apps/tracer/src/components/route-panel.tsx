"use client";

import { LINES } from "@/config/lines";
import type { RoutePlanner } from "@/hooks/use-route-planner";
import { formatDistance, formatDuration } from "@/lib/directions";
import { formatYen } from "@/lib/resolve-action";
import type { TransitLeg } from "@/lib/transit";

function LineBadge({ lineId }: { lineId: string }) {
  const line = LINES.find((l) => l.id === lineId);
  if (!line) return null;
  return (
    <span
      // dark-mode-fixed: dark text on the line's own colour, in both modes.
      className="inline-flex items-center justify-center rounded px-1.5 py-0.5 text-[10px] font-bold text-black"
      style={{ backgroundColor: line.color }}
    >
      {line.code}
    </span>
  );
}

function renderTransitLeg(leg: TransitLeg, i: number) {
  if (leg.kind === "walk") {
    return (
      <div key={i} className="flex items-center gap-2 text-xs text-(--hud-text-muted)">
        <span>🚶</span>
        <span>Walk {formatDuration(leg.durationSec)}</span>
      </div>
    );
  }
  if (leg.kind === "transfer") {
    return (
      <div key={i} className="flex items-center gap-2 text-xs text-(--hud-text-muted)">
        <span>🔁</span>
        <span>Transfer at {leg.from.label}</span>
      </div>
    );
  }
  const line = leg.line ? LINES.find((l) => l.id === leg.line) : undefined;
  return (
    <div key={i} className="flex items-center gap-2 text-xs text-(--hud-ink)">
      <span>🚉</span>
      {leg.line && <LineBadge lineId={leg.line} />}
      <span className="truncate">
        {line?.label ?? "Transit"}
        {typeof leg.stopCount === "number" &&
          `, ${leg.stopCount} stop${leg.stopCount === 1 ? "" : "s"}`}
      </span>
    </div>
  );
}

type Props = {
  planner: RoutePlanner;
  traveling: boolean;
  vehicle: { name: string } | null | undefined;
};

// The bottom panel of the "Go here" flow: computing, travelling, no route, or the route with its
// on-foot and transit options.
export function RoutePanel({ planner, traveling, vehicle }: Props) {
  if (!(planner.route || planner.loading || traveling || planner.routeFailed)) return null;
  return (
    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 w-80 rounded-card bg-(--hud-glass)/90 backdrop-blur-sm border border-(--hud-glass-strong) p-3">
      {planner.loading ? (
        <p className="text-xs text-(--hud-text-muted)">Calculating route…</p>
      ) : traveling ? (
        <p className="text-xs text-(--hud-text-muted)">Travelling…</p>
      ) : planner.routeFailed ? (
        <p className="text-xs text-(--hud-text-muted)">
          Couldn't find a route there. Pick the place again to retry.
        </p>
      ) : planner.route && planner.routePoi ? (
        <div className="flex flex-col gap-2">
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => planner.setTravelMode("walking")}
              className={`flex-1 rounded-control text-xs font-semibold py-1 transition-colors ${
                planner.travelMode === "walking"
                  ? "bg-(--hud-ink)/20 text-(--hud-ink)"
                  : "text-(--hud-text-muted) hover:text-(--hud-ink)"
              }`}
            >
              {vehicle ? vehicle.name : "On foot"}
            </button>
            {!planner.transitUnavailable && (
              <button
                type="button"
                onClick={planner.selectTransit}
                className={`flex-1 rounded-control text-xs font-semibold py-1 transition-colors ${
                  planner.travelMode === "transit"
                    ? "bg-(--hud-ink)/20 text-(--hud-ink)"
                    : "text-(--hud-text-muted) hover:text-(--hud-ink)"
                }`}
              >
                {planner.transitLoading ? "…" : "Transit"}
              </button>
            )}
          </div>
          <p className="text-xs font-semibold text-(--hud-ink)">{planner.routePoi.label}</p>
          {planner.travelMode === "walking" ? (
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-(--hud-text-muted)">
                {formatDuration(planner.route.duration)} · {formatDistance(planner.route.distance)}
              </p>
              <button
                type="button"
                onClick={planner.confirm}
                className="shrink-0 rounded-control bg-(--hud-danger) hover:bg-(--hud-danger-hover) text-(--hud-ink) text-xs font-semibold px-4 py-1.5 transition-colors"
              >
                Go
              </button>
            </div>
          ) : planner.travelMode === "transit" && planner.activePlan && planner.transitPlans ? (
            <div className="flex flex-col gap-2">
              {"best" in planner.transitPlans ? (
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => planner.setTransitMode("best")}
                    className={`flex-1 rounded-control text-left px-2 py-1 transition-colors ${
                      planner.transitMode === "best"
                        ? "bg-(--hud-ink)/20 text-(--hud-ink)"
                        : "text-(--hud-text-muted) hover:text-(--hud-ink)"
                    }`}
                  >
                    <div className="text-[10px] uppercase tracking-wide">Best</div>
                    <div className="text-xs font-semibold">
                      {formatDuration(planner.transitPlans.best.totalDurationSec)} ·{" "}
                      {formatYen(planner.transitPlans.best.totalFareYen)}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => planner.setTransitMode("alternative")}
                    className={`flex-1 rounded-control text-left px-2 py-1 transition-colors ${
                      planner.transitMode === "alternative"
                        ? "bg-(--hud-ink)/20 text-(--hud-ink)"
                        : "text-(--hud-text-muted) hover:text-(--hud-ink)"
                    }`}
                  >
                    <div className="text-[10px] uppercase tracking-wide">Alternative</div>
                    <div className="text-xs font-semibold">
                      {formatDuration(planner.transitPlans.alternative.totalDurationSec)} ·{" "}
                      {formatYen(planner.transitPlans.alternative.totalFareYen)}
                    </div>
                  </button>
                </div>
              ) : (
                <p className="text-xs text-(--hud-text-muted)">
                  {formatDuration(planner.activePlan.totalDurationSec)} ·{" "}
                  {formatYen(planner.activePlan.totalFareYen)}
                </p>
              )}
              <div className="flex flex-col gap-1 max-h-[40vh] overflow-y-auto">
                {planner.activePlan.legs
                  .filter(
                    (l) => !(l.kind === "walk" && l.durationSec === 0 && l.distanceMeters === 0)
                  )
                  .map((l, i) => renderTransitLeg(l, i))}
              </div>
              <button
                type="button"
                onClick={planner.confirm}
                className="self-end rounded-control bg-(--hud-danger) hover:bg-(--hud-danger-hover) text-(--hud-ink) text-xs font-semibold px-4 py-1.5 transition-colors"
              >
                Go
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
