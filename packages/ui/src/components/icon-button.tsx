"use client";

import { CircleNotchIcon, type Icon } from "@phosphor-icons/react";
import { type ButtonHTMLAttributes, forwardRef } from "react";
import { cn } from "../lib/utils";
import { ICON_SIZE, type IconButtonStyle, iconButtonClass } from "./icon-button-class";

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
