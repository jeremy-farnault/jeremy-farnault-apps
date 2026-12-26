"use client";

import { Photo } from "@/components/photo";
import { PhotoSheet, REPORT_REASONS } from "@/components/photo-sheet";
import { PoolFinished } from "@/components/pool-finished";
import { type Pick, swipeIntent, swipeRelease } from "@/lib/swipe";
import { YOUR_TOP_MIN_VOTES } from "@/lib/your-top";
import type { Matchup, MatchupSide, ReportReason } from "@/service";
import { Button } from "@jf/ui";
import { FlagIcon, InfoIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { type CSSProperties, useEffect, useRef, useState } from "react";

/** How long a cast vote's animation plays before the next pair shows (ms). */
const LEAVE_MS = 240;

export type { Pick } from "@/lib/swipe";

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
  poolSlug,
  poolVotes,
  verdict,
  onPick,
  onReport,
}: {
  matchup: Matchup | undefined;
  exhausted: boolean;
  paused: boolean;
  votes: number;
  poolSlug: string;
  /** The voter's votes in this pool: from YOUR_TOP_MIN_VOTES, it links to their top 10. */
  poolVotes: number;
  /** The crowd's verdict on the pair just voted on; hidden while dragging the next one. */
  verdict: { text: string; id: string } | null;
  onPick: (side: Pick) => void;
  onReport: (photoId: string, reason: ReportReason) => void;
}) {
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  // Whether the pointer moved enough that letting go shouldn't count as a tap.
  const dragged = useRef(false);
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  // The pick whose animation is playing; the next pair shows when it ends.
  const [leaving, setLeaving] = useState<Pick | null>(null);
  // Whose photos are open in the sheet; opening it records nothing.
  const [info, setInfo] = useState<"left" | "right" | null>(null);
  const leavingRef = useRef(leaving);
  leavingRef.current = leaving;

  /** Plays the vote's animation (unless motion is reduced), then hands the pick over. */
  const cast = (pick: Pick) => {
    if (leavingRef.current || paused || !matchup) return;
    if (pick !== "skip") navigator.vibrate?.(12);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDrag(null);
      onPick(pick);
      return;
    }
    setLeaving(pick);
    setTimeout(() => {
      setLeaving(null);
      setDrag(null);
      onPick(pick);
    }, LEAVE_MS);
  };

  // Keyboard voting on desktop.
  const castRef = useRef(cast);
  castRef.current = cast;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Arrows inside an open sheet move through it; they never vote.
      if (document.querySelector("dialog[open]")) return;
      if (event.key === "ArrowLeft") castRef.current("left");
      if (event.key === "ArrowRight") castRef.current("right");
      if (event.key === "ArrowUp") castRef.current("skip");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!matchup) return exhausted ? <PoolFinished poolSlug={poolSlug} /> : <LoadingState />;

  const motion = pairMotion(drag, leaving);
  const endDrag = () => {
    dragStart.current = null;
    setDrag(null);
  };

  return (
    <div className="relative flex w-full flex-col items-center gap-3">
      {verdict && !drag && (
        <output
          key={verdict.id}
          className="voter-verdict pointer-events-none absolute top-3 z-10 rounded-full bg-black/70 px-4 py-2 text-sm font-semibold text-white shadow-(--shadow-lifted) backdrop-blur-sm"
        >
          {verdict.text}
        </output>
      )}
      <div
        className={`grid w-full touch-pan-y grid-cols-2 gap-2.5 ${paused ? "opacity-60" : ""}`}
        style={motion.pair}
        onPointerDown={(event) => {
          dragStart.current = { x: event.clientX, y: event.clientY };
          dragged.current = false;
        }}
        onPointerMove={(event) => {
          if (!dragStart.current || leaving) return;
          const dx = event.clientX - dragStart.current.x;
          const dy = event.clientY - dragStart.current.y;
          if (Math.hypot(dx, dy) > 8) dragged.current = true;
          if (dragged.current) setDrag({ dx, dy });
        }}
        onPointerUp={(event) => {
          if (!dragStart.current) return;
          const pick = swipeRelease(
            event.clientX - dragStart.current.x,
            event.clientY - dragStart.current.y
          );
          dragStart.current = null;
          if (pick) cast(pick);
          else setDrag(null);
        }}
        onPointerCancel={endDrag}
      >
        <Card
          key={`${keyOf(matchup)}-left`}
          side={matchup.left}
          style={motion.left}
          onPick={() => {
            if (!dragged.current) cast("left");
          }}
          onReport={(reason) => onReport(matchup.left.photo.id, reason)}
          onInfo={() => setInfo("left")}
          disabled={paused}
        />
        <Card
          key={`${keyOf(matchup)}-right`}
          side={matchup.right}
          style={motion.right}
          onPick={() => {
            if (!dragged.current) cast("right");
          }}
          onReport={(reason) => onReport(matchup.right.photo.id, reason)}
          onInfo={() => setInfo("right")}
          disabled={paused}
        />
      </div>
      <div className="flex w-full items-center justify-between px-1">
        {poolVotes >= YOUR_TOP_MIN_VOTES ? (
          <Link
            href={`/top?pool=${poolSlug}`}
            className="text-xs font-medium text-(--primary) hover:underline"
          >
            Your top 10 →
          </Link>
        ) : (
          <p className="text-xs text-(--text-subtle)">
            {votes} vote{votes === 1 ? "" : "s"} cast
          </p>
        )}
        <Button variant="ghost" size="sm" onClick={() => cast("skip")} disabled={paused}>
          Skip this pair
        </Button>
      </div>
      <PhotoSheet
        side={info ? matchup[info] : null}
        onClose={() => setInfo(null)}
        onReport={onReport}
      />
    </div>
  );
}

const EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";

/**
 * How the pair and each card move. While dragging, the pair follows the finger with a slight
 * tilt, the card being chosen grows and the other fades; letting go short of a vote springs
 * back. Once cast, the winner pops and the other slides away (a skip lifts both away).
 */
function pairMotion(
  drag: { dx: number; dy: number } | null,
  leaving: Pick | null
): { pair: CSSProperties; left: CSSProperties; right: CSSProperties } {
  const settle = `transform ${LEAVE_MS}ms ${EASE}, opacity ${LEAVE_MS}ms ${EASE}`;
  if (leaving === "skip") {
    const away = { transform: "translateY(-40%) scale(0.96)", opacity: 0, transition: settle };
    return { pair: {}, left: away, right: away };
  }
  if (leaving) {
    const winner = { transform: "scale(1.06)", transition: settle, zIndex: 1 };
    const out = leaving === "left" ? 1 : -1;
    const loser = {
      transform: `translateX(${out * 120}%) rotate(${out * 10}deg)`,
      opacity: 0,
      transition: settle,
    };
    return leaving === "left"
      ? { pair: {}, left: winner, right: loser }
      : { pair: {}, left: loser, right: winner };
  }
  if (!drag) {
    const rest = { transition: settle };
    return { pair: rest, left: rest, right: rest };
  }
  const { pick, progress } = swipeIntent(drag.dx, drag.dy);
  const pair: CSSProperties = {
    transform: `translate(${drag.dx * 0.35}px, ${Math.min(drag.dy, 0) * 0.35}px) rotate(${drag.dx * 0.02}deg)`,
  };
  const chosen = { transform: `scale(${1 + 0.04 * progress})` };
  const other = { transform: `scale(${1 - 0.03 * progress})`, opacity: 1 - 0.35 * progress };
  if (pick === "left") return { pair, left: chosen, right: other };
  if (pick === "right") return { pair, left: other, right: chosen };
  if (pick === "skip")
    return { pair, left: { opacity: 1 - 0.3 * progress }, right: { opacity: 1 - 0.3 * progress } };
  return { pair, left: {}, right: {} };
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

function Card({
  side,
  style,
  onPick,
  onReport,
  onInfo,
  disabled,
}: {
  side: MatchupSide;
  style: CSSProperties;
  onInfo: () => void;
  onPick: () => void;
  onReport: (reason: ReportReason) => void;
  disabled: boolean;
}) {
  const [reporting, setReporting] = useState(false);
  return (
    <figure
      className={`relative ${CARD_HEIGHT} overflow-hidden rounded-card bg-(--photo-backdrop) card-raised will-change-transform`}
      style={style}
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
      <button
        type="button"
        onClick={onInfo}
        aria-label={`See all photos of ${side.name}`}
        aria-haspopup="dialog"
        className="absolute top-2 left-2 flex items-center gap-1 rounded-full bg-black/35 py-1 pr-2 pl-1.5 text-xs font-medium text-white/90 backdrop-blur-sm hover:text-white"
      >
        <InfoIcon size={14} />
        {side.photos.length > 1 && <span>{side.photos.length}</span>}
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
          {REPORT_REASONS.map((r) => (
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
