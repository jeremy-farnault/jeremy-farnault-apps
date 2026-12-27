"use client";

import { useOffline } from "@/lib/local/connection";
import { useOutboxCounts } from "@/lib/local/live";

/**
 * The quiet line under the header while offline. Everything stays editable: changes are saved
 * on the device and sent once the connection is back; the line counts the ones waiting.
 */
export function OfflineBanner() {
  const offline = useOffline();
  const { pending } = useOutboxCounts();
  if (!offline) return null;
  return (
    <output className="mx-4 mt-4 block w-[calc(100%-2rem)] rounded-control border border-(--border) bg-(--lift-150) px-4 py-2 text-sm text-(--text-muted)">
      {pending === 0
        ? "Offline — changes are saved on this device"
        : `Offline — ${pending} ${pending === 1 ? "change" : "changes"} saved on this device, sent when you're back online`}
    </output>
  );
}
