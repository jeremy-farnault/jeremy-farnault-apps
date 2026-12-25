"use client";

import { useOffline } from "@/lib/local/connection";
import type { ReactNode } from "react";

/**
 * Write controls, locked while Noter is offline (it reads only): `inert` takes them out of
 * clicks, taps and the keyboard, and they fade. Adds no box of its own (`display: contents`).
 */
export function OfflineLock({ children }: { children: ReactNode }) {
  const offline = useOffline();
  return (
    <div
      inert={offline}
      className={offline ? "contents [&>*]:opacity-40" : "contents"}
      data-offline-lock={offline ? "locked" : undefined}
    >
      {children}
    </div>
  );
}

/** The quiet line under the header while offline. */
export function OfflineBanner() {
  const offline = useOffline();
  if (!offline) return null;
  return (
    <output className="mx-4 mt-4 block w-[calc(100%-2rem)] rounded-control border border-(--border) bg-(--lift-150) px-4 py-2 text-sm text-(--text-muted)">
      Offline — reading only
    </output>
  );
}
