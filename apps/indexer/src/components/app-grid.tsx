"use client";

import type { ShowcaseApp } from "@/config/showcase";
import { useViewerRole } from "@jf/ui";
import { isLockedFor } from "@jf/ui/config/apps";
import { LockSimpleIcon } from "@phosphor-icons/react";
import Image from "next/image";
import Link from "next/link";

export function AppGrid({ apps }: { apps: ShowcaseApp[] }) {
  const role = useViewerRole();
  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 sm:gap-x-10 sm:gap-y-10 lg:grid-cols-4">
      {apps.map((app) => {
        // Locked tiles stay links: the showcase still opens, and the app shows why it's locked.
        const locked = role !== undefined && isLockedFor(app, role);
        return (
          <Link
            key={app.id}
            href={`/${app.id}`}
            scroll={false}
            {...(locked && { "aria-label": `${app.name} (needs approval)` })}
            className="group flex flex-col items-center gap-3 outline-none"
          >
            {/* An app icon keeps the phone icons' squircle, not a card's corner. */}
            <div className="relative h-20 w-20 overflow-hidden rounded-[22px] shadow-[0_10px_24px_0_rgba(0,0,0,0.12)] transition-transform duration-200 ease-out group-hover:scale-105 group-focus-visible:scale-105 group-focus-visible:ring-2 group-focus-visible:ring-(--text-subtle) sm:h-24 sm:w-24">
              <Image
                src={`/icons/${app.id}.png`}
                alt={`${app.name} icon`}
                fill
                sizes="96px"
                className={locked ? "object-cover opacity-50" : "object-cover"}
              />
              {locked && (
                <span
                  aria-hidden
                  data-testid="app-lock"
                  className="absolute right-1.5 bottom-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-(--card) text-(--text)"
                >
                  <LockSimpleIcon size={14} weight="bold" />
                </span>
              )}
            </div>
            <span
              className={
                locked
                  ? "text-sm font-medium text-(--text-secondary)"
                  : "text-sm font-medium text-(--text)"
              }
            >
              {app.name}
            </span>
          </Link>
        );
      })}
    </div>
  );
}
