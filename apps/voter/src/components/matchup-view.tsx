"use client";

import { Photo } from "@/components/photo";
import type { Matchup, MatchupSide, ReportReason } from "@/service";
import { Button } from "@jf/ui";
import { FlagIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

/** How far a horizontal drag must travel to count as a swipe, in pixels. */
const SWIPE_DISTANCE = 60;

export type Pick = "left" | "right" | "skip";

const keyOf = (m: Matchup) => [m.left.personId, m.right.personId].sort().join(":");

/**
 * Two people side by side. Swiping left votes for the left one, swiping right for the right
 * one, swiping up skips; tapping a card or pressing an arrow key does the same. The vote
 * screen owns the queue; this only shows its first matchup and reports picks.
 */
export function MatchupView({
  matchup,
  exhausted,
  paused,
  votes,
  onPick,
  onReport,
}: {
  matchup: Matchup | undefined;
  exhausted: boolean;
  paused: boolean;
  votes: number;
  onPick: (side: Pick) => void;
  onReport: (photoId: string, reason: ReportReason) => void;
}) {
  const dragStart = useRef<{ x: number; y: number } | null>(null);

  // Keyboard voting on desktop.
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") pickRef.current("left");
      if (event.key === "ArrowRight") pickRef.current("right");
      if (event.key === "ArrowUp") pickRef.current("skip");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!matchup) return exhausted ? <EmptyState /> : <LoadingState />;

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div
        className={`grid w-full touch-pan-y grid-cols-2 gap-3 transition-opacity ${
          paused ? "opacity-60" : ""
        }`}
        onPointerDown={(event) => {
          dragStart.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerUp={(event) => {
          if (dragStart.current === null) return;
          const dx = event.clientX - dragStart.current.x;
          const dy = event.clientY - dragStart.current.y;
          dragStart.current = null;
          if (Math.abs(dx) >= Math.abs(dy)) {
            if (dx <= -SWIPE_DISTANCE) onPick("left");
            else if (dx >= SWIPE_DISTANCE) onPick("right");
          } else if (dy <= -SWIPE_DISTANCE) onPick("skip");
        }}
        onPointerCancel={() => {
          dragStart.current = null;
        }}
      >
        <Card
          key={`${keyOf(matchup)}-left`}
          side={matchup.left}
          onPick={() => onPick("left")}
          onReport={(reason) => onReport(matchup.left.photo.id, reason)}
          disabled={paused}
        />
        <Card
          key={`${keyOf(matchup)}-right`}
          side={matchup.right}
          onPick={() => onPick("right")}
          onReport={(reason) => onReport(matchup.right.photo.id, reason)}
          disabled={paused}
        />
      </div>
      <Button variant="ghost" size="sm" onClick={() => onPick("skip")} disabled={paused}>
        Skip
      </Button>
      <p className="text-xs text-(--text-subtle)">
        You've cast {votes} vote{votes === 1 ? "" : "s"}
      </p>
    </div>
  );
}

/** While the queue refills after very fast swiping. */
function LoadingState() {
  return (
    <div className="grid w-full grid-cols-2 gap-3" aria-busy="true">
      {[0, 1].map((i) => (
        <div
          key={i}
          className="aspect-[3/4] w-full animate-pulse rounded-card bg-(--surface-200)"
        />
      ))}
    </div>
  );
}

const REASONS: { reason: ReportReason; label: string }[] = [
  { reason: "inappropriate", label: "Inappropriate" },
  { reason: "wrong_person", label: "Wrong person" },
  { reason: "copyright", label: "Copyright" },
];

function Card({
  side,
  onPick,
  onReport,
  disabled,
}: {
  side: MatchupSide;
  onPick: () => void;
  onReport: (reason: ReportReason) => void;
  disabled: boolean;
}) {
  const [reporting, setReporting] = useState(false);
  return (
    <figure className="flex flex-col gap-1.5">
      <button
        type="button"
        onClick={onPick}
        disabled={disabled}
        aria-label={`Vote for ${side.name}`}
        className="overflow-hidden rounded-card bg-(--surface-200) focus-visible:outline-2 focus-visible:outline-(--primary)"
      >
        <Photo
          width={500}
          src={side.photo.url}
          alt={side.name}
          draggable={false}
          className="aspect-[3/4] w-full select-none object-cover"
        />
      </button>
      <figcaption className="relative flex flex-col px-1">
        <button
          type="button"
          onClick={() => setReporting((r) => !r)}
          aria-label={`Report this photo of ${side.name}`}
          className="absolute top-0.5 right-0 text-(--text-subtle) hover:text-(--text)"
        >
          <FlagIcon size={14} />
        </button>
        <Link href={`/people/${side.personId}`} className="pr-5 font-semibold hover:underline">
          {side.name}
        </Link>
        <span className="truncate pr-5 text-xs text-(--text-subtle)">{side.photo.credit}</span>
        {reporting && (
          <span className="mt-1 flex flex-wrap gap-1">
            {REASONS.map((r) => (
              <Button
                key={r.reason}
                size="sm"
                variant="outline"
                disabled={disabled}
                onClick={() => {
                  setReporting(false);
                  onReport(r.reason);
                }}
              >
                {r.label}
              </Button>
            ))}
          </span>
        )}
      </figcaption>
    </figure>
  );
}

function EmptyState() {
  return (
    <p className="py-16 text-center text-(--text-subtle)">
      Nothing left to vote on here. Check back soon.
    </p>
  );
}
