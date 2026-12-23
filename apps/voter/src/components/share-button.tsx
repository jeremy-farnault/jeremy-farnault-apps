"use client";

import { Button } from "@jf/ui";
import { ShareNetworkIcon } from "@phosphor-icons/react";
import { toast } from "sonner";

/** Shares the current page: the native share sheet where there is one, else a copied link. */
export function ShareButton({ title }: { title: string }) {
  const share = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
      } catch {
        // Closing the share sheet isn't an error.
      }
      return;
    }
    await navigator.clipboard.writeText(url);
    toast.success("Link copied");
  };

  return (
    <Button variant="outline" size="sm" onClick={share} className="gap-1.5">
      <ShareNetworkIcon size={14} weight="bold" />
      Share
    </Button>
  );
}
