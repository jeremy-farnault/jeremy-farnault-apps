"use client";

import type { ReactNode } from "react";
import { cn } from "../lib/utils";

interface FloatingAction {
  icon: ReactNode;
  /** Read by screen readers: the buttons show only their icon. */
  label: string;
  onClick: () => void;
}

interface FloatingActionsProps {
  /** The quieter button, on the left. */
  secondary: FloatingAction;
  /** The app's main action, in its colour, on the right. */
  primary: FloatingAction;
  /** Overrides the placement, e.g. `absolute z-[3000]` to float over a map. */
  className?: string;
}

/** Two icon buttons floating at the bottom of the page, like `FloatingCTA` with a second action. Give the page `pb-floating`. */
export function FloatingActions({ secondary, primary, className }: FloatingActionsProps) {
  return (
    <div
      className={cn(
        "fixed bottom-[calc(2rem_+_env(safe-area-inset-bottom))] left-1/2 z-50 flex -translate-x-1/2 gap-3",
        className
      )}
      style={{ animation: "cta-slide-up 0.3s cubic-bezier(0.34,1.56,0.64,1) both" }}
    >
      <button
        type="button"
        onClick={secondary.onClick}
        aria-label={secondary.label}
        title={secondary.label}
        className="flex h-14 w-14 items-center justify-center rounded-card border border-(--border) bg-(--card) text-(--text-secondary) shadow-(--shadow-modal) hover:bg-(--surface-150)"
      >
        {secondary.icon}
      </button>
      <button
        type="button"
        onClick={primary.onClick}
        aria-label={primary.label}
        title={primary.label}
        className="vivid flex h-14 w-14 items-center justify-center rounded-card bg-(--primary) text-(--primary-foreground) shadow-(--shadow-modal) hover:bg-(--secondary) hover:text-(--text-on-strong-hue)"
      >
        {primary.icon}
      </button>
    </div>
  );
}
