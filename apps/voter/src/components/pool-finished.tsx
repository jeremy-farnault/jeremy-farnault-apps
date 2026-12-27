"use client";

import { yourTopAction } from "@/app/actions";
import type { YourTop } from "@/service";
import { useEffect, useState } from "react";
import { ShareTopButton } from "./share-top-button";
import { YourTopList } from "./your-top-list";

/** Shown when a pool has no pairs left: the voter's own top 10, the session's ending. */
export function PoolFinished({ poolSlug }: { poolSlug: string }) {
  const [top, setTop] = useState<YourTop | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    setTop(undefined);
    yourTopAction(poolSlug).then(
      (found) => live && setTop(found),
      () => live && setTop(null)
    );
    return () => {
      live = false;
    };
  }, [poolSlug]);

  return (
    <div className="flex w-full flex-col items-center gap-4 py-4">
      <div className="text-center">
        <h2 className="text-xl font-semibold">You've seen every pair</h2>
        <p className="text-sm text-(--text-muted)">
          Here's your own top 10. Check back soon for more.
        </p>
      </div>
      {top === undefined && (
        <div className="flex w-full flex-col gap-2" aria-hidden>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-16 w-full animate-pulse rounded-card voter-well" />
          ))}
        </div>
      )}
      {top && <YourTopList top={top} />}
      {top && top.people.length > 0 && <ShareTopButton poolSlug={poolSlug} />}
    </div>
  );
}
