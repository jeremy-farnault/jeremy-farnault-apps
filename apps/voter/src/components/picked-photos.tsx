"use client";

import { removePickedPhotoAction } from "@/app/admin/actions";
import { useState, useTransition } from "react";
import { toast } from "sonner";

/** The person's live photos in the photo picker, each with a way to remove it. */
export function PickedPhotos({
  personId,
  photos,
}: {
  personId: string;
  photos: { id: string; url: string; credit: string }[];
}) {
  const [removing, setRemoving] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  if (photos.length === 0) return null;

  const remove = (photoId: string) => {
    if (!window.confirm("Remove this photo from Voter?")) return;
    setRemoving(photoId);
    startTransition(async () => {
      const result = await removePickedPhotoAction(personId, photoId);
      setRemoving(null);
      if (result.ok) toast.success("Photo removed");
      else toast.error(result.message);
    });
  };

  return (
    <ul className="flex gap-2 overflow-x-auto pb-1">
      {photos.map((p) => (
        <li key={p.id} className="flex w-24 shrink-0 flex-col gap-1">
          <img
            src={p.url}
            alt={p.credit}
            title={p.credit}
            className={`aspect-[3/4] w-full rounded-control object-cover ${removing === p.id ? "opacity-40" : ""}`}
          />
          <button
            type="button"
            onClick={() => remove(p.id)}
            disabled={removing !== null}
            className="text-xs text-(--text-subtle) hover:text-(--error) hover:underline"
          >
            Remove
          </button>
        </li>
      ))}
    </ul>
  );
}
