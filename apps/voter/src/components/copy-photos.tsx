"use client";

import { copyPhotosAction } from "@/app/admin/actions";
import { Button } from "@jf/ui";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";

/** Photos waiting only because they haven't been copied yet aren't listed: that's the count. */
const NOT_COPIED_YET = "Waiting to be copied";
/** How many failed photos are listed by name. */
const LISTED = 20;

/**
 * Copies photos still served by Wikimedia to Voter's own storage, run after run while the page
 * is open, until none are left; each copied photo goes live. Lists photos whose copy failed.
 */
export function CopyPhotos({
  uncopied,
  pending,
}: {
  uncopied: number;
  pending: { photoId: string; personName: string; reason: string | null }[];
}) {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [left, setLeft] = useState(uncopied);
  const [copied, setCopied] = useState(0);
  const [failed, setFailed] = useState(0);
  const stop = useRef(false);

  const run = async () => {
    stop.current = false;
    setRunning(true);
    setCopied(0);
    setFailed(0);
    const skip: string[] = [];
    let total = 0;
    while (!stop.current) {
      let result: Awaited<ReturnType<typeof copyPhotosAction>>;
      try {
        result = await copyPhotosAction(skip);
      } catch {
        toast.error("A run failed; stopped. Start again to continue.");
        break;
      }
      if (!result.ok) {
        toast.error(result.message);
        break;
      }
      skip.push(...result.failed);
      total += result.copied;
      setCopied(total);
      setFailed(skip.length);
      setLeft(result.left + skip.length);
      if (result.left === 0) break;
    }
    setRunning(false);
    toast.success(
      `Copied ${total} photo${total === 1 ? "" : "s"}${skip.length ? `, ${skip.length} failed` : ""}`
    );
    router.refresh();
  };

  const failures = pending.filter((p) => p.reason && p.reason !== NOT_COPIED_YET);

  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <span>
          {left === 0
            ? "Every photo is served from Voter's storage."
            : `${left} photo${left === 1 ? " is" : "s are"} still served by Wikimedia.`}
        </span>
        {running ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              stop.current = true;
            }}
          >
            Stop after this run
          </Button>
        ) : (
          left > 0 && (
            <Button size="sm" onClick={run}>
              Copy photos
            </Button>
          )
        )}
      </div>
      {(running || copied > 0) && (
        <p className="font-medium">
          {running ? "Copying… " : ""}
          {copied} copied{failed > 0 ? `, ${failed} failed` : ""}. Keep this page open.
        </p>
      )}
      {failures.length > 0 && (
        <ul className="flex flex-col gap-1">
          {failures.slice(0, LISTED).map((p) => (
            <li key={p.photoId} className="text-(--text-subtle)">
              <span className="text-(--text)">{p.personName}</span>, waiting: {p.reason}
            </li>
          ))}
          {failures.length > LISTED && (
            <li className="text-(--text-subtle)">and {failures.length - LISTED} more</li>
          )}
        </ul>
      )}
    </div>
  );
}
