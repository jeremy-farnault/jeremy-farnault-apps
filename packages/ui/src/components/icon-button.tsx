"use client";

import { CircleNotchIcon, type Icon } from "@phosphor-icons/react";
import { type ButtonHTMLAttributes, forwardRef } from "react";
import { cn } from "../lib/utils";

export type IconButtonSize = "sm" | "md";
export type IconButtonVariant = "ghost" | "soft" | "overlay";

export interface IconButtonStyle {
  /** `sm` (32px) in rows and cards, `md` (40px) in headers and dialogs. */
  size?: IconButtonSize | undefined;
  /**
   * `ghost` (the default) on a card or the page, `soft` with its own fill on a busy
   * background, `overlay` round and dark over a photo or a coloured card.
   */
  variant?: IconButtonVariant | undefined;
  /** `danger` turns the icon red on hover, for delete and remove. */
  tone?: "default" | "danger" | undefined;
  /** A toggle's state: shown filled while pressed. */
  pressed?: boolean | undefined;
}

const SIZE: Record<IconButtonSize, string> = { sm: "h-8 w-8", md: "h-10 w-10" };
const ICON_SIZE: Record<IconButtonSize, number> = { sm: 16, md: 18 };

const VARIANT: Record<IconButtonVariant, string> = {
  ghost: "rounded-control text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text)",
  soft: "rounded-control bg-(--lift-150) text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text)",
  // dark-mode-fixed: a dark chip over a photo or a card's colour, in both modes.
  overlay: "rounded-full bg-(--grey-900)/70 text-white backdrop-blur-sm hover:bg-(--grey-900)/90",
};

/**
 * The look of an icon button, for a link or a trigger that can't be an `IconButton`
 * (`<Link className={iconButtonClass({ size: "md" })}>`). Its tap area is at least 44px,
 * reaching past the drawn button: keep 12px between neighbours for the full area each.
 */
export function iconButtonClass({
  size = "sm",
  variant = "ghost",
  tone = "default",
  pressed = false,
}: IconButtonStyle = {}): string {
  return cn(
    "relative inline-flex shrink-0 items-center justify-center transition-colors",
    "after:absolute after:inset-[min(0px,calc((100%-44px)/2))] after:content-['']",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring) focus-visible:ring-offset-2",
    "disabled:pointer-events-none disabled:opacity-50",
    SIZE[size],
    VARIANT[variant],
    pressed && variant !== "overlay" && "bg-(--surface-200) text-(--text)",
    tone === "danger" && "hover:text-(--error)"
  );
}

export type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> &
  IconButtonStyle & {
    icon: Icon;
    /** The screen-reader name and the hover tooltip: the button shows only its icon. */
    label: string;
    /** Swaps the icon for a spinner and disables the button. */
    loading?: boolean;
  };

/** A button that is only an icon (edit, delete, archive, close, arrows). */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  {
    icon: IconComponent,
    label,
    size = "sm",
    variant,
    tone,
    pressed,
    loading = false,
    disabled,
    className,
    ...props
  },
  ref
) {
  const iconSize = ICON_SIZE[size];
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      {...(pressed !== undefined && { "aria-pressed": pressed })}
      disabled={disabled || loading}
      {...props}
      className={cn(iconButtonClass({ size, variant, tone, pressed }), className)}
    >
      {loading ? (
        <CircleNotchIcon size={iconSize} className="animate-spin" aria-hidden />
      ) : (
        <IconComponent size={iconSize} aria-hidden />
      )}
    </button>
  );
});
