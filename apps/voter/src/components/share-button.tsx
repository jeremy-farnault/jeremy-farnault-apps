"use client";

import { Button } from "@jf/ui";
import { ShareNetworkIcon } from "@phosphor-icons/react";
import { toast } from "sonner";

/**
 * Shares a link: the native share sheet where there is one, else a copied link. The current
 * page by default; `getPath` makes the link first (saving a top 10, say).
 */
export function ShareButton({
  title,
  getPath,
  label = "Share",
}: {
  title: string;
  getPath?: () => Promise<string | null>;
  label?: string;
}) {
  const share = async () => {
    let url = window.location.href;
    if (getPath) {
      const path = await getPath().catch(() => null);
      if (!path) {
        toast.error("Couldn't make a link, try again");
        return;
      }
      url = new URL(path, window.location.origin).href;
    }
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
      {label}
    </Button>
  );
}
