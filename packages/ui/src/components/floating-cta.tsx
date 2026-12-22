"use client";

import { CircleNotchIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { cn } from "../lib/utils";

interface FloatingCTAProps {
  /** Read by screen readers and shown as a tooltip: the button shows only its icon. */
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
}

/** The page's main action, an icon button floating at the bottom. Give the page `pb-floating`. */
export function FloatingCTA({ label, icon, onClick, disabled, loading }: FloatingCTAProps) {
  return (
    <div
      className="fixed bottom-[calc(2rem_+_env(safe-area-inset-bottom))] left-1/2 z-50 -translate-x-1/2"
      style={{ animation: "cta-slide-up 0.3s cubic-bezier(0.34,1.56,0.64,1) both" }}
    >
      <button
        onClick={onClick}
        disabled={disabled ?? loading}
        aria-label={label}
        title={label}
        className={cn(
          "flex h-14 w-14 items-center justify-center rounded-card",
          "vivid bg-(--primary) text-(--primary-foreground)",
          "shadow-(--shadow-modal)",
          "hover:bg-(--secondary)",
          "disabled:cursor-not-allowed disabled:opacity-50"
        )}
        type="button"
      >
        {loading ? <CircleNotchIcon size={20} className="animate-spin" /> : icon}
      </button>
    </div>
  );
}
