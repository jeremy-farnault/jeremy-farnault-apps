"use client";

import { adminAddPhotoAction, removePickedPhotoAction } from "@/app/admin/actions";
import { centredCrop } from "@/lib/crop";
import { resizeImage } from "@/lib/resize-image";
import { TextInput } from "@jf/ui";
import { IMAGE_ACCEPT, imageProblem } from "@jf/ui/image-limits";
import { PlusIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { CropEditor } from "./crop-editor";

/** Photos are sent this large at most: room to crop a sharp 600 × 800 card. */
const UPLOAD_MAX_SIDE = 2000;

interface Draft {
  file: File;
  src: string;
  width: number;
  height: number;
  /** The photo it takes the place of, when replacing. */
  replaces: string | null;
}

/**
 * A person's live photos, each with Replace and Remove, and a way to add more. A new photo
 * opens in the crop editor first.
 */
export function PhotoManager({
  personId,
  name,
  photos,
}: {
  personId: string;
  name: string;
  photos: { id: string; url: string; credit: string }[];
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const replacing = useRef<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [credit, setCredit] = useState("");
  const [source, setSource] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  // The chosen file's preview address is let go once it's no longer shown.
  useEffect(
    () => () => {
      if (draft) URL.revokeObjectURL(draft.src);
    },
    [draft]
  );

  const choose = (replaces: string | null) => {
    replacing.current = replaces;
    fileRef.current?.click();
  };

  const onFile = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = "";
    if (!file) return;
    const problem = imageProblem(file);
    if (problem) {
      toast.error(problem);
      return;
    }
    const src = URL.createObjectURL(file);
    const img = new Image();
    img.src = src;
    try {
      await img.decode();
    } catch {
      URL.revokeObjectURL(src);
      toast.error("Could not read that photo");
      return;
    }
    setDraft({
      file,
      src,
      width: img.naturalWidth,
      height: img.naturalHeight,
      replaces: replacing.current,
    });
  };

  const save = (crop: { x: number; y: number; width: number; height: number }) => {
    if (!draft) return;
    setBusy("draft");
    startTransition(async () => {
      const form = new FormData();
      form.set("personId", personId);
      form.set("photo", await resizeImage(draft.file, UPLOAD_MAX_SIDE));
      form.set("crop", JSON.stringify(crop));
      form.set("credit", credit);
      form.set("source", source);
      if (draft.replaces) form.set("replaces", draft.replaces);
      const result = await adminAddPhotoAction(form);
      setBusy(null);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(draft.replaces ? "Photo replaced" : "Photo added");
      setDraft(null);
    });
  };

  const remove = (photoId: string) => {
    if (!window.confirm("Remove this photo from Voter?")) return;
    setBusy(photoId);
    startTransition(async () => {
      const result = await removePickedPhotoAction(personId, photoId);
      setBusy(null);
      if (result.ok) toast.success("Photo removed");
      else toast.error(result.message);
    });
  };

  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept={IMAGE_ACCEPT}
        className="hidden"
        onChange={(e) => onFile(e.target.files?.[0])}
      />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {photos.map((p) => (
          <li key={p.id} className="flex flex-col gap-1.5">
            <img
              src={p.url}
              alt={`${name}: ${p.credit}`}
              className={`aspect-[3/4] w-full rounded-card bg-(--photo-backdrop) object-cover card-raised ${busy === p.id ? "opacity-40" : ""}`}
            />
            {p.credit && <p className="truncate px-1 text-xs text-(--text-subtle)">{p.credit}</p>}
            <div className="flex gap-2 px-1 text-sm">
              <button
                type="button"
                onClick={() => choose(p.id)}
                disabled={busy !== null}
                className="font-medium hover:underline"
              >
                Replace
              </button>
              <button
                type="button"
                onClick={() => remove(p.id)}
                disabled={busy !== null}
                className="text-(--text-subtle) hover:text-(--error) hover:underline"
              >
                Remove
              </button>
            </div>
          </li>
        ))}
        <li>
          <button
            type="button"
            onClick={() => choose(null)}
            disabled={busy !== null}
            className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed border-(--border) text-sm text-(--text-muted) hover:text-(--text)"
          >
            <PlusIcon size={28} />
            Add a photo
          </button>
        </li>
      </ul>
      {draft && (
        <CropEditor
          src={draft.src}
          title={draft.replaces ? `New photo of ${name}` : `Photo of ${name}`}
          imageWidth={draft.width}
          imageHeight={draft.height}
          initial={centredCrop(draft.width, draft.height)}
          busy={busy === "draft"}
          keepLabel={draft.replaces ? "Replace" : "Add"}
          onKeep={save}
          onClose={() => setDraft(null)}
        >
          <TextInput value={credit} onChange={setCredit} placeholder="Credit (optional)" />
          <TextInput value={source} onChange={setSource} placeholder="Where it's from (optional)" />
        </CropEditor>
      )}
    </>
  );
}
