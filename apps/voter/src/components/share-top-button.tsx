"use client";

import { shareTopAction } from "@/app/actions";
import { ShareButton } from "./share-button";

/** Saves the voter's top 10 in a pool as it is now, then shares its public link. */
export function ShareTopButton({ poolSlug }: { poolSlug: string }) {
  return (
    <ShareButton
      title="My top 10 on Voter"
      label="Share my top 10"
      getPath={() => shareTopAction(poolSlug)}
    />
  );
}
