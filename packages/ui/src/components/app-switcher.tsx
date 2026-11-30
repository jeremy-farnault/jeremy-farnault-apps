"use client";

import { LockSimpleIcon, SquaresFourIcon } from "@phosphor-icons/react";
import * as Popover from "@radix-ui/react-popover";
import { useState } from "react";
import { apps, isLockedFor } from "../config/apps";
import { cn } from "../lib/utils";
import { useViewerRole } from "./viewer-role";

interface AppSwitcherProps {
  currentAppId?: string;
  className?: string;
}

export function AppSwitcher({ currentAppId, className }: AppSwitcherProps) {
  const [open, setOpen] = useState(false);
  const role = useViewerRole();

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          aria-label="Open app switcher"
          className={cn(
            "flex h-10 w-10 items-center justify-center rounded-full",
            "bg-(--surface-150) text-(--text-secondary)",
            "hover:bg-(--surface-200) hover:text-(--text)",
            className
          )}
          type="button"
        >
          <SquaresFourIcon size={20} />
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          className={cn(
            "z-50 rounded-[22px] bg-(--card) p-3",
            "shadow-[0_25px_36px_0_rgba(0,0,0,0.25)]",
            "animate-[overlay-in_0.3s_ease-in-out]",
            "outline-none"
          )}
        >
          <div className="grid grid-cols-3 gap-2">
            {apps.map((app) => {
              // Locked apps stay links: their lock page says why and offers Request access.
              const locked = role !== undefined && isLockedFor(app, role);
              return (
                <a
                  key={app.id}
                  href={app.href}
                  onClick={() => setOpen(false)}
                  {...(locked && { "aria-label": `${app.name} (needs approval)` })}
                  className={cn(
                    "relative flex flex-col items-center gap-1 rounded-[14px] p-3 text-[10px] text-(--text)",
                    "hover:bg-(--surface-150)",
                    currentAppId === app.id && "bg-(--surface-150) font-semibold",
                    locked && "text-(--text-secondary)"
                  )}
                >
                  <app.icon size={24} className={cn(locked && "opacity-50")} />
                  {app.name}
                  {locked && (
                    <LockSimpleIcon
                      size={12}
                      weight="bold"
                      aria-hidden
                      data-testid="app-lock"
                      className="absolute top-1.5 right-1.5"
                    />
                  )}
                </a>
              );
            })}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
