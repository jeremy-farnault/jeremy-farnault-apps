"use client";

import { XIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";

// Furyodachi's furyo, one tap away from every app (ticket 15 of the game).
// The badge polls the save API's status route (on load, on focus and every few minutes) for a
// red dot when a vital is under 25%. The game itself loads only on a tap, in an iframe to its
// embed mode: a portrait popover on desktop, full screen on mobile. Closing removes the iframe.
// Logged out (the API answers 401) or the API unreachable, the badge doesn't show.

const GAME_URL = process.env.NEXT_PUBLIC_FURYODACHI_URL ?? "https://furyodachi.jeremyfarnault.com";
const API_URL = process.env.NEXT_PUBLIC_FURYO_API_URL ?? "https://furyo-api.jeremyfarnault.com";
const POLL_MS = 5 * 60 * 1000;

// The furyo's portrait (Furyodachi look-and-feel ticket 06): loaded from the game's site, at
// half its 96 px. The portraits are paid assets: they can't sit in this public repo.
const FACE_SIZE = 48;

/** What the status route answers. */
export type FuryoStatus =
  | { status: "none" }
  | { status: "unknown" }
  // gender: since the game's look-and-feel ticket 06; an older API leaves it out (his face).
  | { status: "furyo"; name: string; gender?: "male" | "female"; needsYou: boolean; over: boolean };

interface FuryoBadgeProps {
  gameUrl?: string;
  apiUrl?: string;
  pollMs?: number;
}

export function FuryoBadge({
  gameUrl = GAME_URL,
  apiUrl = API_URL,
  pollMs = POLL_MS,
}: FuryoBadgeProps) {
  const [status, setStatus] = useState<FuryoStatus | null>(null);
  const [open, setOpen] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`${apiUrl}/api/status`, {
        credentials: "include",
        cache: "no-store",
      });
      if (res.status === 401) return setStatus(null);
      if (res.ok) setStatus((await res.json()) as FuryoStatus);
      // Any other failure keeps the last status: a blip shouldn't hide him.
    } catch {
      // Offline or the API down: same.
    }
  }, [apiUrl]);

  useEffect(() => {
    if (open) return;
    void refresh();
    const onFocus = () => void refresh();
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(() => void refresh(), pollMs);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [open, refresh, pollMs]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!status) return null;

  const name = status.status === "furyo" ? status.name : "Furyodachi";
  const needsYou = status.status === "furyo" && status.needsYou;
  const over = status.status === "furyo" && status.over;
  // No furyo yet, or a save the API can't read: his face.
  const face = `${gameUrl}/badge/${status.status === "furyo" && status.gender === "female" ? "female" : "male"}.png`;
  // No furyo yet: straight to the new-game screen.
  const src = `${gameUrl}/embed${status.status === "none" ? "?new" : ""}`;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={needsYou ? `${name} needs you` : `Open ${name}`}
        aria-expanded={open}
        className="fixed right-4 bottom-4 z-[4500] rounded-xl border border-(--border) bg-(--surface-raised) p-1.5 shadow-[0_8px_24px_0_rgba(0,0,0,0.25)] transition-transform hover:scale-105"
      >
        <img
          src={face}
          alt=""
          width={FACE_SIZE}
          height={FACE_SIZE}
          data-testid="furyo-face"
          // Game over: greyed out, like his sprite on the epilogue.
          className={`block rounded-md ${over ? "opacity-70 grayscale" : ""}`}
        />
        {needsYou && (
          <span
            data-testid="furyo-red-dot"
            className="absolute -top-1 -right-1 h-3.5 w-3.5 rounded-full border-2 border-(--surface-raised) bg-(--red-500)"
          />
        )}
      </button>

      {open && (
        // In the game's colours (its panel and text), so the band with the name and the close
        // button reads as part of the game, which fills the rest. On a phone the dialog covers
        // the whole screen, below the browser's toolbar too, so nothing of the app shows; its
        // content stays within the dynamic viewport.
        <dialog
          open
          aria-label={name}
          className="fixed inset-0 z-[4600] m-0 h-auto max-h-none w-full max-w-none overflow-hidden border-0 bg-[#1c1a24] p-0 text-[#f2e8d5] md:inset-auto md:right-4 md:bottom-20 md:h-[680px] md:max-h-[calc(100dvh-6rem)] md:w-[360px] md:rounded-2xl md:border md:border-[#3d3747] md:shadow-[0_25px_36px_0_rgba(0,0,0,0.25)]"
        >
          <div className="flex h-dvh flex-col md:h-full">
            <div className="flex h-10 shrink-0 items-center justify-between px-3 text-sm font-semibold">
              <span>{name}</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="rounded-lg p-1 text-[#8c8296] hover:bg-white/10 hover:text-[#f2e8d5]"
              >
                <XIcon size={18} />
              </button>
            </div>
            <iframe src={src} title={name} className="block w-full flex-1 border-0" />
          </div>
        </dialog>
      )}
    </>
  );
}
