"use client";

import { FireIcon, HandSwipeRightIcon, RankingIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";

const SEEN_KEY = "voter:intro-seen";

/**
 * One screen on a device's first visit, over the vote screen (whose first pair is already
 * there behind it). One tap dismisses it, and the device remembers. Someone who has already
 * voted never sees it.
 */
export function Intro({ hasVoted }: { hasVoted: boolean }) {
  // Decided after hydration, from this device's storage, so the server render stays the same.
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || ref.current?.open) return;
    ref.current?.showModal();
    // Focus starts on the card, not the button, so no focus ring shows before any key.
    card.current?.focus();
  }, [open]);
  useEffect(() => {
    try {
      if (!hasVoted && !localStorage.getItem(SEEN_KEY)) setOpen(true);
    } catch {
      // Storage blocked (some private modes): skip the intro rather than show it every time.
    }
  }, [hasVoted]);

  if (!open) return null;
  const dismiss = () => {
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {
      // Nothing to remember it in; it's gone for this visit all the same.
    }
    setOpen(false);
  };

  return (
    // Escape counts as seen too.
    <dialog
      ref={ref}
      aria-labelledby="intro-title"
      onClose={dismiss}
      className="voter-intro mx-auto mt-auto mb-4 w-[calc(100%-2rem)] max-w-sm bg-transparent p-0 text-(--text) backdrop:bg-black/60 backdrop:backdrop-blur-sm sm:my-auto"
    >
      <div
        ref={card}
        tabIndex={-1}
        className="flex w-full max-w-sm flex-col items-center gap-5 rounded-card bg-(--surface-raised) px-6 pt-8 pb-6 text-center shadow-(--shadow-lifted) outline-none"
      >
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-(--primary) text-(--primary-foreground)">
          <FireIcon size={30} weight="fill" />
        </span>
        <div className="flex flex-col gap-1.5">
          <h2 id="intro-title" className="text-2xl font-semibold">
            Swipe to pick, see how you compare
          </h2>
          <p className="text-sm text-(--text-muted)">
            Two famous faces at a time. Pick the better looking one, and everyone's picks make the
            ranking.
          </p>
        </div>
        <ul className="flex w-full flex-col gap-2.5 text-left text-sm">
          <li className="flex items-center gap-3">
            <HandSwipeRightIcon size={22} className="shrink-0 text-(--primary)" />
            Swipe toward a photo, or tap it. Swipe up to skip.
          </li>
          <li className="flex items-center gap-3">
            <RankingIcon size={22} className="shrink-0 text-(--primary)" />
            See what the crowd picked, and build your own top 10.
          </li>
        </ul>
        <button
          type="button"
          onClick={dismiss}
          className="w-full rounded-full bg-(--primary) px-5 py-3 font-semibold text-(--primary-foreground)"
        >
          Start voting
        </button>
      </div>
    </dialog>
  );
}
