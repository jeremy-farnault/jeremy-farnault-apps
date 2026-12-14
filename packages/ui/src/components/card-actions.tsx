"use client";

import type { ReactNode } from "react";
import { cn } from "../lib/utils";
import { Tooltip } from "./tooltip";

interface CardActionsProps {
  children: ReactNode;
  /** Keep the actions shown, e.g. while one of their dialogs is open. */
  pinned?: boolean;
  className?: string;
}

/**
 * A card's action buttons: shown on hover (always on touch screens), and clicks on them
 * never reach the card underneath. The card needs the `group` class.
 */
export function CardActions({ children, pinned, className }: CardActionsProps) {
  return (
    <div
      className={cn(
        "transition-opacity duration-150",
        pinned
          ? "opacity-100"
          : "opacity-0 group-hover:opacity-100 [@media(pointer:coarse)]:opacity-100",
        className
      )}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {children}
    </div>
  );
}

interface CardActionButtonProps {
  /** Read by screen readers. */
  label: string;
  /** Shown on hover; none when omitted. */
  tooltip?: string;
  icon: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  /** Replaces the default dark chip, e.g. for a button on a plain card. */
  className?: string;
}

const DARK_CHIP =
  // dark-mode-fixed: a dark chip over a card's image or colour, in both modes.
  "flex h-7 w-7 items-center justify-center rounded-full bg-(--grey-900) text-white transition-colors hover:bg-(--grey-700)";

/** One round icon button in a card's actions. */
export function CardActionButton({
  label,
  tooltip,
  icon,
  onClick,
  disabled,
  className,
}: CardActionButtonProps) {
  const button = (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={className ?? DARK_CHIP}
    >
      {icon}
    </button>
  );
  return tooltip ? <Tooltip content={tooltip}>{button}</Tooltip> : button;
}
