"use client";

import { addPhotoAction } from "@/app/people/[id]/actions";
import { resizeImage } from "@/lib/resize-image";
import { Button, TextInput } from "@jf/ui";
import { IMAGE_ACCEPT, imageProblem } from "@jf/ui/image-limits";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";

/** Upload a photo of this person, with its credit. It goes live once the safety check passes. */
export function AddPhotoForm({ personId }: { personId: string }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [credit, setCredit] = useState("");
  const [source, setSource] = useState("");
  const [isPending, startTransition] = useTransition();

  const submit = () =>
    startTransition(async () => {
      if (!file) return;
      const problem = imageProblem(file);
      if (problem) {
        toast.error(problem);
        return;
      }
      const form = new FormData();
      form.set("personId", personId);
      form.set("photo", await resizeImage(file));
      form.set("credit", credit);
      form.set("source", source);
      const result = await addPhotoAction(form);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success("Photo added");
      setFile(null);
      setCredit("");
      setSource("");
      if (fileRef.current) fileRef.current.value = "";
    });

  return (
    <section className="flex flex-col gap-2 rounded-card bg-(--surface-200) p-4">
      <h2 className="font-semibold">Add a photo</h2>
      <p className="text-xs text-(--text-subtle)">
        Only photos you're allowed to share: your own, or freely licensed ones (CC0, CC BY, CC
        BY-SA, public domain). Credit the photographer and licence.
      </p>
      <input
        ref={fileRef}
        type="file"
        accept={IMAGE_ACCEPT}
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        className="text-sm"
      />
      <TextInput
        value={credit}
        onChange={setCredit}
        placeholder="Credit, e.g. Jane Doe, CC BY 4.0"
      />
      <TextInput
        value={source}
        onChange={setSource}
        placeholder="Where it's from (link, optional)"
      />
      <Button
        size="sm"
        className="self-start"
        disabled={isPending || !file || credit.trim() === ""}
        onClick={submit}
      >
        {isPending ? "Checking…" : "Upload"}
      </Button>
    </section>
  );
}
