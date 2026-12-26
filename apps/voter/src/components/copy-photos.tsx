"use client";

import { copyPhotosAction } from "@/app/admin/actions";
import { Button } from "@jf/ui";
import { useTransition } from "react";
import { toast } from "sonner";

/**
 * Copies photos still served by Wikimedia to Voter's own storage, and lists photos waiting
 * to go live because their copy failed.
 */
export function CopyPhotos({
  uncopied,
  pending,
}: {
  uncopied: number;
  pending: { photoId: string; personName: string; reason: string | null }[];
}) {
  const [isPending, startTransition] = useTransition();
  const copy = () =>
    startTransition(async () => {
      const result = await copyPhotosAction();
      if (!result.ok) toast.error(result.message);
      else if (result.failed > 0) {
        toast.error(`Copied ${result.copied}, ${result.failed} failed: ${result.firstReason}`);
      } else toast.success(`Copied ${result.copied} photo${result.copied === 1 ? "" : "s"}`);
    });

  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <span>
          {uncopied === 0
            ? "Every photo is served from Voter's storage."
            : `${uncopied} photo${uncopied === 1 ? " is" : "s are"} still served by Wikimedia.`}
        </span>
        {uncopied > 0 && (
          <Button size="sm" disabled={isPending} onClick={copy}>
            {isPending ? "Copying…" : "Copy photos"}
          </Button>
        )}
      </div>
      {pending.length > 0 && (
        <ul className="flex flex-col gap-1">
          {pending.map((p) => (
            <li key={p.photoId} className="text-(--text-subtle)">
              <span className="text-(--text)">{p.personName}</span>, waiting:{" "}
              {p.reason ?? "not copied yet"}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
