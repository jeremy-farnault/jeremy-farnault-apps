"use client";

import {
  createClasserAction,
  generatePresignedUploadUrlAction,
  updateClasserAction,
} from "@/lib/actions";
import type { ClasserResult } from "@/lib/actions";
import { errorMessage, unwrap } from "@jf/auth/action";
import {
  ActionModal,
  IMAGE_ACCEPT,
  TextInput,
  Textarea,
  cn,
  iconButtonClass,
  useImageField,
} from "@jf/ui";
import { XIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

type FormState = {
  name: string;
  description: string;
};

export type ClasserForEdit = {
  id: string;
  name: string;
  description: string | null;
  imageKey: string | null;
  imageUrl: string | null;
};

type Props = {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (result: ClasserResult, isEdit: boolean) => void;
  classer?: ClasserForEdit | undefined;
};

export function ClasserFormModal({ isOpen, onClose, onSuccess, classer }: Props) {
  const isEdit = classer !== undefined;

  const [form, setForm] = useState<FormState>({ name: "", description: "" });
  const [nameError, setNameError] = useState<string | undefined>();
  const image = useImageField();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      if (classer) {
        setForm({ name: classer.name, description: classer.description ?? "" });
        image.reset(
          classer.imageKey && classer.imageUrl
            ? { key: classer.imageKey, url: classer.imageUrl }
            : null
        );
      } else {
        setForm({ name: "", description: "" });
        image.reset();
      }
      setNameError(undefined);
    }
  }, [isOpen, classer, image.reset]);

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    if (key === "name") setNameError(undefined);
  }

  async function handleSubmit() {
    if (!form.name.trim()) {
      setNameError("Name is required");
      return;
    }

    setSubmitting(true);
    try {
      const { imageKey, removeImage } = await image.resolve((request) =>
        unwrap(generatePresignedUploadUrlAction(request))
      );

      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        imageKey,
      };

      let result: ClasserResult;
      if (isEdit) {
        result = await unwrap(
          updateClasserAction({
            id: classer.id,
            ...payload,
            removeImage,
          })
        );
      } else {
        result = await unwrap(createClasserAction(payload));
      }

      onSuccess(result, isEdit);
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ActionModal
      isOpen={isOpen}
      onClose={() => !submitting && onClose()}
      size="large"
      title={isEdit ? "Edit Classer" : "New Classer"}
      content={
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="classer-name" className="text-sm font-medium text-(--text-secondary)">
              Name
            </label>
            <TextInput
              id="classer-name"
              value={form.name}
              onChange={(v) => setField("name", v)}
              placeholder="e.g. Best Coffees, Favourite Films…"
              disabled={submitting}
            />
            {nameError && <p className="text-xs text-(--error)">{nameError}</p>}
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="classer-description"
              className="text-sm font-medium text-(--text-secondary)"
            >
              Description
            </label>
            <Textarea
              id="classer-description"
              value={form.description}
              onChange={(v) => setField("description", v)}
              placeholder="What is this list about? (optional)"
              disabled={submitting}
            />
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="classer-image" className="text-sm font-medium text-(--text-secondary)">
              Image
            </label>
            {image.previewUrl ? (
              <div className="relative w-full">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={image.previewUrl}
                  alt="Preview"
                  className="h-40 w-full rounded-card object-cover"
                />
                <button
                  type="button"
                  onClick={image.remove}
                  disabled={submitting}
                  aria-label="Remove image"
                  // dark-mode-fixed: a scrim chip over the image preview, in both modes.
                  className={cn(
                    iconButtonClass({ variant: "overlay" }),
                    "absolute top-2 right-2 disabled:cursor-not-allowed"
                  )}
                >
                  <XIcon size={14} weight="bold" />
                </button>
              </div>
            ) : (
              <input
                key={image.inputKey}
                id="classer-image"
                type="file"
                accept={IMAGE_ACCEPT}
                disabled={submitting}
                onChange={image.pick}
                className="text-sm text-(--text-secondary) file:mr-3 file:rounded-control file:border-0 file:bg-(--surface-150) file:px-3 file:py-1.5 file:text-sm file:text-(--text) file:cursor-pointer hover:file:bg-(--surface-200)"
              />
            )}
          </div>
        </div>
      }
      secondaryButton={{ label: "Cancel", onClick: onClose }}
      primaryButton={{
        label: submitting ? "Saving…" : isEdit ? "Save" : "Create",
        loading: submitting,
        onClick: handleSubmit,
      }}
    />
  );
}
