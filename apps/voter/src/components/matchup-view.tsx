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

/**
 * How tall a card is: the screen left under the header, the tabs, the pool chip and the row
 * below the cards, so both photos are fully visible without scrolling.
 */
export const CARD_HEIGHT = "h-[calc(100dvh-15rem)] min-h-80 max-h-[44rem]";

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
        className={`grid w-full touch-pan-y grid-cols-2 gap-2.5 transition-opacity ${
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
      <div className="flex w-full items-center justify-between px-1">
        <p className="text-xs text-(--text-subtle)">
          {votes} vote{votes === 1 ? "" : "s"} cast
        </p>
        <Button variant="ghost" size="sm" onClick={() => onPick("skip")} disabled={paused}>
          Skip this pair
        </Button>
      </div>
    </div>
  );
}

/** While the queue refills after very fast swiping. */
function LoadingState() {
  return (
    <div className="grid w-full grid-cols-2 gap-3" aria-busy="true">
      {[0, 1].map((i) => (
        <div key={i} className={`${CARD_HEIGHT} w-full animate-pulse rounded-card voter-well`} />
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
    <figure
      className={`relative ${CARD_HEIGHT} overflow-hidden rounded-card bg-(--photo-backdrop) card-raised`}
    >
      <button
        type="button"
        onClick={onPick}
        disabled={disabled}
        aria-label={`Vote for ${side.name}`}
        className="absolute inset-0 h-full w-full focus-visible:outline-2 focus-visible:outline-(--primary) focus-visible:-outline-offset-2"
      >
        <Photo
          width={500}
          src={side.photo.url}
          alt={side.name}
          draggable={false}
          className="h-full w-full select-none object-cover"
        />
      </button>
      <button
        type="button"
        onClick={() => setReporting((r) => !r)}
        aria-label={`Report this photo of ${side.name}`}
        aria-expanded={reporting}
        className="absolute top-2 right-2 rounded-full bg-black/35 p-1.5 text-white/85 backdrop-blur-sm hover:text-white"
      >
        <FlagIcon size={14} />
      </button>
      {/* The name on the photo, over a scrim so it reads on any picture, in both themes. */}
      <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-(image:--photo-scrim) px-3 pt-10 pb-2.5 text-white">
        <Link
          href={`/people/${side.personId}`}
          className="pointer-events-auto self-start text-base leading-tight font-semibold drop-shadow-sm hover:underline"
        >
          {side.name}
        </Link>
        <span className="truncate text-[10px] text-white/60">{side.photo.credit}</span>
      </figcaption>
      {reporting && (
        <div className="absolute inset-x-2 top-11 flex flex-col gap-1.5 rounded-control bg-(--surface-raised) p-2 shadow-(--shadow-lifted)">
          <span className="px-1 text-xs text-(--text-muted)">Report this photo</span>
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
        </div>
      )}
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
