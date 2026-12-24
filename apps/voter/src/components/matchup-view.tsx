"use client";

import { reportPhotoAction, voteAction } from "@/app/actions";
import type { Matchup, MatchupSide, ReportReason } from "@/service";
import { Button } from "@jf/ui";
import { FlagIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

/** How far a horizontal drag must travel to count as a swipe, in pixels. */
const SWIPE_DISTANCE = 60;

type Pick = "left" | "right" | "skip";

/**
 * Two people side by side. Swiping left votes for the left one, swiping right for the right
 * one, swiping up skips; tapping a card or pressing an arrow key does the same.
 */
export function MatchupView({ initial, initialVotes }: { initial: Matchup; initialVotes: number }) {
  const [matchup, setMatchup] = useState<Matchup | null>(initial);
  const [votes, setVotes] = useState(initialVotes);
  const [isPending, startTransition] = useTransition();
  const dragStart = useRef<{ x: number; y: number } | null>(null);

  const pick = (side: Pick) => {
    if (!matchup || isPending) return;
    const current = matchup;
    // One id per swipe: if the request is sent again, the vote still counts once.
    const clientId = crypto.randomUUID();
    startTransition(async () => {
      const result = await voteAction(current, side, clientId);
      if (result.error) toast(result.error);
      else if (side !== "skip") setVotes((n) => n + 1);
      setMatchup(result.matchup);
    });
  };

  const report = (photoId: string, reason: ReportReason) => {
    if (!matchup || isPending) return;
    const current = matchup;
    startTransition(async () => {
      const result = await reportPhotoAction(current, photoId, reason);
      toast.success("Thanks, we'll take a look");
      setMatchup(result.matchup);
    });
  };

  // Keyboard voting on desktop.
  const pickRef = useRef(pick);
  pickRef.current = pick;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") pickRef.current("left");
      if (event.key === "ArrowRight") pickRef.current("right");
      if (event.key === "ArrowUp") pickRef.current("skip");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!matchup) return <EmptyState />;

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div
        className={`grid w-full touch-pan-y grid-cols-2 gap-3 transition-opacity ${
          isPending ? "opacity-60" : ""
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
            if (dx <= -SWIPE_DISTANCE) pick("left");
            else if (dx >= SWIPE_DISTANCE) pick("right");
          } else if (dy <= -SWIPE_DISTANCE) pick("skip");
        }}
        onPointerCancel={() => {
          dragStart.current = null;
        }}
      >
        <Card
          side={matchup.left}
          onPick={() => pick("left")}
          onReport={(reason) => report(matchup.left.photo.id, reason)}
          disabled={isPending}
        />
        <Card
          side={matchup.right}
          onPick={() => pick("right")}
          onReport={(reason) => report(matchup.right.photo.id, reason)}
          disabled={isPending}
        />
      </div>
      <Button variant="ghost" size="sm" onClick={() => pick("skip")} disabled={isPending}>
        Skip
      </Button>
      <p className="text-xs text-(--text-subtle)">
        You've cast {votes} vote{votes === 1 ? "" : "s"}
      </p>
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
        <img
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
