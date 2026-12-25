"use client";

import { moreMatchupsAction, recordAction, reportPhotoAction } from "@/app/actions";
import type { Matchup, MatchupSide, ReportReason } from "@/service";
import { Button } from "@jf/ui";
import { FlagIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

/** How far a horizontal drag must travel to count as a swipe, in pixels. */
const SWIPE_DISTANCE = 60;
/** Matchups the screen keeps ready, and the level below which it fetches more. */
const QUEUE_SIZE = 3;
const TOP_UP_BELOW = 2;
/** Retries for a vote whose request failed, with doubling waits from this one (ms). */
const MAX_RETRIES = 4;
const FIRST_RETRY_MS = 500;
/** How long voting pauses after the rate limit, before the held vote is sent again (ms). */
const RATE_LIMIT_PAUSE_MS = 5000;

/** Judged pairs kept to leave out of top-ups: enough to cover votes still on their way. */
const JUDGED_KEPT = 50;

type Pick = "left" | "right" | "skip";

const pairOf = (m: Matchup): [string, string] => [m.left.personId, m.right.personId];
const keyOf = (m: Matchup) => [m.left.personId, m.right.personId].sort().join(":");

/**
 * Two people side by side. Swiping left votes for the left one, swiping right for the right
 * one, swiping up skips; tapping a card or pressing an arrow key does the same.
 *
 * The next matchups are already here, photos loaded: a swipe moves on at once and the vote
 * goes to the server in the background, retried if it fails. A resend counts once (each
 * swipe has its own id), so retrying is always safe.
 */
export function MatchupView({
  poolSlug,
  livingOnly,
  initialQueue,
  initialVotes,
}: {
  poolSlug: string;
  livingOnly: boolean;
  initialQueue: Matchup[];
  initialVotes: number;
}) {
  const [queue, setQueue] = useState(initialQueue);
  const [votes, setVotes] = useState(initialVotes);
  const [exhausted, setExhausted] = useState(initialQueue.length === 0);
  const [paused, setPaused] = useState(false);
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const queueRef = useRef(queue);
  queueRef.current = queue;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  // Pairs judged on this screen: left out of top-ups until the server has them.
  const judged = useRef<[string, string][]>([]);
  const fetching = useRef(false);

  const topUp = useCallback(async () => {
    if (fetching.current) return;
    fetching.current = true;
    try {
      const held = queueRef.current.map(pairOf);
      const more = await moreMatchupsAction(
        poolSlug,
        livingOnly,
        [...held, ...judged.current],
        QUEUE_SIZE
      );
      if (more.length === 0) setExhausted(true);
      setQueue((q) => {
        const keys = new Set(q.map(keyOf));
        return [...q, ...more.filter((m) => !keys.has(keyOf(m)))].slice(0, QUEUE_SIZE + 1);
      });
    } catch {
      // Offline or a server error: the next swipe tries again.
    } finally {
      fetching.current = false;
    }
  }, [poolSlug, livingOnly]);

  useEffect(() => {
    if (queue.length < TOP_UP_BELOW && !exhausted) void topUp();
  }, [queue.length, exhausted, topUp]);

  // Load the photos of the matchups waiting behind this one, so they show at once.
  useEffect(() => {
    for (const m of queue.slice(1)) {
      for (const url of [m.left.photo.url, m.right.photo.url]) new Image().src = url;
    }
  }, [queue]);

  const send = useCallback(
    async (matchup: Matchup, side: Pick, clientId: string, attempt = 0): Promise<void> => {
      try {
        const result = await recordAction(matchup, side, clientId);
        if (!result.ok) {
          toast("Slow down a little");
          setPaused(true);
          setTimeout(() => {
            setPaused(false);
            void send(matchup, side, clientId, attempt);
          }, RATE_LIMIT_PAUSE_MS);
        }
      } catch {
        if (attempt >= MAX_RETRIES) return;
        setTimeout(
          () => void send(matchup, side, clientId, attempt + 1),
          FIRST_RETRY_MS * 2 ** attempt
        );
      }
    },
    []
  );

  const pick = (side: Pick) => {
    const current = queueRef.current[0];
    if (!current || pausedRef.current) return;
    // One id per swipe: if the request is sent again, the vote still counts once.
    const clientId = crypto.randomUUID();
    judged.current = [...judged.current, pairOf(current)].slice(-JUDGED_KEPT);
    setQueue((q) => q.slice(1));
    if (side !== "skip") setVotes((n) => n + 1);
    void send(current, side, clientId);
  };

  const report = (photoId: string, reason: ReportReason) => {
    setQueue((q) => q.filter((m) => m.left.photo.id !== photoId && m.right.photo.id !== photoId));
    toast.success("Thanks, we'll take a look");
    void reportPhotoAction(photoId, reason);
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

  const matchup = queue[0];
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
            if (dx <= -SWIPE_DISTANCE) pick("left");
            else if (dx >= SWIPE_DISTANCE) pick("right");
          } else if (dy <= -SWIPE_DISTANCE) pick("skip");
        }}
        onPointerCancel={() => {
          dragStart.current = null;
        }}
      >
        <Card
          key={`${keyOf(matchup)}-left`}
          side={matchup.left}
          onPick={() => pick("left")}
          onReport={(reason) => report(matchup.left.photo.id, reason)}
          disabled={paused}
        />
        <Card
          key={`${keyOf(matchup)}-right`}
          side={matchup.right}
          onPick={() => pick("right")}
          onReport={(reason) => report(matchup.right.photo.id, reason)}
          disabled={paused}
        />
      </div>
      <Button variant="ghost" size="sm" onClick={() => pick("skip")} disabled={paused}>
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
