"use client";

import { voteAction } from "@/app/actions";
import type { Matchup, MatchupSide } from "@/service";
import { useEffect, useRef, useState, useTransition } from "react";

/** How far a horizontal drag must travel to count as a swipe, in pixels. */
const SWIPE_DISTANCE = 60;

type Pick = "left" | "right";

/**
 * Two people side by side. Swiping left votes for the left one, swiping right for the right
 * one; tapping a card or pressing an arrow key does the same.
 */
export function MatchupView({ initial }: { initial: Matchup }) {
  const [matchup, setMatchup] = useState<Matchup | null>(initial);
  const [isPending, startTransition] = useTransition();
  const dragStart = useRef<number | null>(null);

  const pick = (side: Pick) => {
    if (!matchup || isPending) return;
    const current = matchup;
    startTransition(async () => {
      setMatchup(await voteAction(current, side));
    });
  };

  // Keyboard voting on desktop.
  const pickRef = useRef(pick);
  pickRef.current = pick;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") pickRef.current("left");
      if (event.key === "ArrowRight") pickRef.current("right");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!matchup) return <EmptyState />;

  return (
    <div
      className={`grid w-full touch-pan-y grid-cols-2 gap-3 transition-opacity ${
        isPending ? "opacity-60" : ""
      }`}
      onPointerDown={(event) => {
        dragStart.current = event.clientX;
      }}
      onPointerUp={(event) => {
        if (dragStart.current === null) return;
        const distance = event.clientX - dragStart.current;
        dragStart.current = null;
        if (distance <= -SWIPE_DISTANCE) pick("left");
        else if (distance >= SWIPE_DISTANCE) pick("right");
      }}
      onPointerCancel={() => {
        dragStart.current = null;
      }}
    >
      <Card side={matchup.left} onPick={() => pick("left")} disabled={isPending} />
      <Card side={matchup.right} onPick={() => pick("right")} disabled={isPending} />
    </div>
  );
}

function Card({
  side,
  onPick,
  disabled,
}: {
  side: MatchupSide;
  onPick: () => void;
  disabled: boolean;
}) {
  return (
    <figure className="flex flex-col gap-1.5">
      <button
        type="button"
        onClick={onPick}
        disabled={disabled}
        aria-label={`Vote for ${side.name}`}
        className="overflow-hidden rounded-2xl bg-(--surface-200) focus-visible:outline-2 focus-visible:outline-(--primary)"
      >
        <img
          src={side.photo.url}
          alt={side.name}
          draggable={false}
          className="aspect-[3/4] w-full select-none object-cover"
        />
      </button>
      <figcaption className="flex flex-col px-1">
        <span className="font-semibold">{side.name}</span>
        <span className="truncate text-xs text-(--text-subtle)">{side.photo.credit}</span>
      </figcaption>
    </figure>
  );
}

function EmptyState() {
  return (
    <p className="py-16 text-center text-(--text-subtle)">
      Nobody to vote on yet. Check back soon.
    </p>
  );
}
