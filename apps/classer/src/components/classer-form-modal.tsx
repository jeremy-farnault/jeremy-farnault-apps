"use client";

import {
  createClasserAction,
  generatePresignedUploadUrlAction,
  updateClasserAction,
} from "@/lib/actions";
import type { ClasserResult } from "@/lib/actions";
import { errorMessage, unwrap } from "@jf/auth/action";
import { Button, IMAGE_ACCEPT, TextInput, Textarea, useImageField } from "@jf/ui";
import { RankingIcon, XIcon } from "@phosphor-icons/react";
import * as Dialog from "@radix-ui/react-dialog";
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

  async function handleSubmit(e: React.SyntheticEvent) {
    e.preventDefault();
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
    <Dialog.Root open={isOpen} onOpenChange={(open: boolean) => !open && !submitting && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[9000] flex items-center justify-center bg-[rgba(34,34,38,0.30)] backdrop-blur-[13px] animate-[overlay-in_0.3s_ease-in-out] sm:p-4">
          {/* Full screen on mobile, a card from sm up, like ActionModal's large modals. */}
          <Dialog.Content className="relative flex h-dvh w-full flex-col overflow-y-auto bg-(--card) p-8 shadow-[0_25px_36px_0_rgba(0,0,0,0.25)] outline-none animate-[modal-in_0.3s_ease-in-out] sm:h-auto sm:max-h-[90vh] sm:max-w-[600px] sm:rounded-[22px]">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              aria-label="Close dialog"
              className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full text-(--text-muted) hover:text-(--text) disabled:cursor-not-allowed disabled:opacity-50"
            >
              <XIcon size={16} weight="bold" />
            </button>

            <Dialog.Title className="mb-6 flex items-center gap-2 text-base font-semibold text-(--text)">
              <RankingIcon size={18} weight="bold" className="text-(--green-500)" />
              {isEdit ? "Edit Classer" : "New Classer"}
            </Dialog.Title>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="classer-name"
                  className="text-sm font-medium text-(--text-secondary)"
                >
                  Name
                </label>
                <TextInput
                  id="classer-name"
                  value={form.name}
                  onChange={(v) => setField("name", v)}
                  placeholder="e.g. Best Coffees, Favourite Films…"
                  disabled={submitting}
                />
                {nameError && <p className="text-xs text-red-500">{nameError}</p>}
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
                <label
                  htmlFor="classer-image"
                  className="text-sm font-medium text-(--text-secondary)"
                >
                  Image
                </label>
                {image.previewUrl ? (
                  <div className="relative w-full">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={image.previewUrl}
                      alt="Preview"
                      className="h-40 w-full rounded-[12px] object-cover"
                    />
                    <button
                      type="button"
                      onClick={image.remove}
                      disabled={submitting}
                      aria-label="Remove image"
                      // dark-mode-fixed: a scrim chip over the image preview, in both modes.
                      className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70 disabled:cursor-not-allowed"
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
                    className="text-sm text-(--text-secondary) file:mr-3 file:rounded-[8px] file:border-0 file:bg-(--surface-150) file:px-3 file:py-1.5 file:text-sm file:text-(--text) file:cursor-pointer hover:file:bg-(--surface-200)"
                  />
                )}
              </div>

              <div className="mt-2 flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={onClose}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button type="submit" className="flex-1" disabled={submitting}>
                  {submitting ? "Saving…" : isEdit ? "Save" : "Create"}
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
