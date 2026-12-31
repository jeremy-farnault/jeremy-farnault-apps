"use client";

import {
  ClockCounterClockwiseIcon,
  GearSixIcon,
  InfinityIcon,
  KeyIcon,
} from "@phosphor-icons/react";
import * as Popover from "@radix-ui/react-popover";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Theme } from "../lib/theme";
import { cn } from "../lib/utils";
import { HomeCurrencySelect, type HomeCurrencySetting } from "./home-currency-select";
import { ThemeToggle } from "./theme-toggle";

import { INDEXER_URL } from "../config/links";

interface UserMenuProps {
  email: string;
  name?: string;
  image?: string;
  settingsHref?: string;
  onLogout: () => void;
  /**
   * Saves a theme preference (`setTheme` from `@jf/auth/settings-actions`). When given, the
   * menu shows the Light / Dark / System control.
   */
  onThemeChange?: (theme: Theme) => Promise<void>;
  /**
   * Reads and saves the home currency (`getHomeCurrencySetting` and `setHomeCurrency` from
   * `@jf/auth/settings-actions`). When both are given, the menu shows the currency picker.
   */
  loadHomeCurrency?: () => Promise<HomeCurrencySetting | null>;
  onHomeCurrencyChange?: (currency: string) => Promise<void>;
  /**
   * Makes the Changelog row a plain link instead of a client-side one. Indexer needs it: its
   * `@modal/(.)[appId]` route would catch a client-side `/changelog`. In an app, the client-side
   * link lets the app's intercepting route open the changelog modal.
   */
  plainChangelogLink?: boolean;
  /**
   * The Change password row's link, or null for an account without a password (Google only):
   * then there's no row. Loaded when the menu opens, so a page pays nothing for it.
   */
  loadPasswordHref?: () => Promise<string | null>;
}

const ROW =
  "flex w-full items-center gap-2 rounded-control px-4 py-2.5 text-left text-sm text-(--text) hover:bg-(--surface-150)";

/** The Change password row, once its link has loaded; nothing without a password or offline. */
function PasswordRow({
  load,
  onClick,
}: { load: () => Promise<string | null>; onClick: () => void }) {
  const [href, setHref] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    load().then(
      (h) => live && setHref(h),
      () => {}
    );
    return () => {
      live = false;
    };
  }, [load]);
  if (!href) return null;
  return (
    <a href={href} onClick={onClick} className={ROW}>
      <KeyIcon size={18} weight="bold" />
      Change password
    </a>
  );
}

export function UserMenu({
  email,
  name,
  image,
  settingsHref,
  onLogout,
  onThemeChange,
  loadHomeCurrency,
  onHomeCurrencyChange,
  plainChangelogLink = false,
  loadPasswordHref,
}: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const letter = name?.[0] ?? email.split("@")[0]?.[0] ?? "?";

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          aria-label="Open user menu"
          className={cn(
            "flex h-10 w-10 items-center justify-center rounded-full",
            "bg-(--primary)",
            "hover:opacity-90"
          )}
          type="button"
        >
          {image ? (
            <img
              src={image}
              alt={name ?? email}
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-full object-cover"
            />
          ) : (
            <span className="text-xl font-semibold uppercase text-(--text)">{letter}</span>
          )}
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          className={cn(
            "z-50 rounded-card bg-(--card) p-2",
            "shadow-(--shadow-modal)",
            "animate-[overlay-in_0.3s_ease-in-out]",
            "outline-none min-w-[140px]"
          )}
        >
          {onThemeChange && (
            <>
              <ThemeToggle onChange={onThemeChange} />
              <div className="mx-2 my-1 h-px bg-(--border)" aria-hidden />
            </>
          )}
          {loadHomeCurrency && onHomeCurrencyChange && (
            <>
              <HomeCurrencySelect load={loadHomeCurrency} onChange={onHomeCurrencyChange} />
              <div className="mx-2 my-1 h-px bg-(--border)" aria-hidden />
            </>
          )}
          {settingsHref && (
            <a
              href={settingsHref}
              onClick={() => setOpen(false)}
              className={cn(
                "flex w-full items-center gap-2 rounded-control px-4 py-2.5 text-left text-sm text-(--text)",
                "hover:bg-(--surface-150)"
              )}
            >
              <GearSixIcon size={18} weight="bold" />
              Settings
            </a>
          )}
          {loadPasswordHref && (
            <PasswordRow load={loadPasswordHref} onClick={() => setOpen(false)} />
          )}
          <a
            href={INDEXER_URL}
            onClick={() => setOpen(false)}
            className={cn(
              "flex w-full items-center gap-2 rounded-control px-4 py-2.5 text-left text-sm text-(--text)",
              "hover:bg-(--surface-150)"
            )}
          >
            <InfinityIcon size={18} weight="bold" />
            All apps
          </a>
          {plainChangelogLink ? (
            <a
              href="/changelog"
              onClick={() => setOpen(false)}
              className={cn(
                "flex w-full items-center gap-2 rounded-control px-4 py-2.5 text-left text-sm text-(--text)",
                "hover:bg-(--surface-150)"
              )}
            >
              <ClockCounterClockwiseIcon size={18} weight="bold" />
              Changelog
            </a>
          ) : (
            <Link
              href="/changelog"
              onClick={() => setOpen(false)}
              className={cn(
                "flex w-full items-center gap-2 rounded-control px-4 py-2.5 text-left text-sm text-(--text)",
                "hover:bg-(--surface-150)"
              )}
            >
              <ClockCounterClockwiseIcon size={18} weight="bold" />
              Changelog
            </Link>
          )}
          <button
            onClick={() => {
              setOpen(false);
              onLogout();
            }}
            className={cn(
              "w-full rounded-control px-4 py-2.5 text-left text-sm text-(--text)",
              "hover:bg-(--surface-150)"
            )}
            type="button"
          >
            Log out
          </button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
