"use client";

import { ItemImage } from "@/components/item-image";
import { ActionModal } from "@jf/ui";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

/** Replaces the item's image with an uploaded one, or removes it. */
export function ImageModal({
  isOpen,
  onClose,
  currentUrl,
  onSave,
}: {
  isOpen: boolean;
  onClose: () => void;
  currentUrl: string | null;
  /** A file to upload, or null to remove the image. */
  onSave: (file: File | null) => Promise<void>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) setFile(null);
  }, [isOpen]);
  useEffect(() => {
    if (!file) {
      setFileUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setFileUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function save(next: File | null) {
    if (saving) return;
    setSaving(true);
    try {
      await onSave(next);
      onClose();
    } catch {
      toast.error("Couldn't save the image. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ActionModal
      isOpen={isOpen}
      onClose={onClose}
      title="Image"
      size="small"
      content={
        <div className="flex items-center gap-4">
          <ItemImage url={fileUrl ?? currentUrl} size="lg" />
          <div className="flex flex-col items-start gap-2 text-sm">
            <button
              type="button"
              onClick={() => input.current?.click()}
              className="font-medium text-(--text) hover:underline"
            >
              {file ? "Pick another…" : "Upload an image…"}
            </button>
            {currentUrl && !file && (
              <button
                type="button"
                onClick={() => void save(null)}
                className="text-(--text-muted) hover:text-(--red-500)"
              >
                Remove image
              </button>
            )}
          </div>
          <input
            ref={input}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </div>
      }
      primaryButton={{
        label: "Save",
        onClick: () => void save(file),
        loading: saving,
        disabled: !file,
      }}
      secondaryButton={{ label: "Cancel", onClick: onClose }}
    />
  );
}
