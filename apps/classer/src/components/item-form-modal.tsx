"use client";

import {
  createItemAction,
  generatePresignedUploadUrlAction,
  updateItemAction,
} from "@/lib/actions";
import type { ItemResult } from "@/lib/actions";
import { errorMessage, unwrap } from "@jf/auth/action";
import {
  ActionModal,
  IMAGE_ACCEPT,
  Select,
  SelectItem,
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
  rank: number;
};

export type ItemForEdit = {
  id: string;
  name: string;
  description: string | null;
  imageKey: string | null;
  imageUrl: string | null;
  rank: number;
};

type Props = {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (result: ItemResult) => void;
  classerId: string;
  itemCount: number;
  item?: ItemForEdit;
};

export function ItemFormModal({ isOpen, onClose, onSuccess, classerId, itemCount, item }: Props) {
  const isEdit = item !== undefined;
  const maxRank = isEdit ? itemCount : itemCount + 1;
  const defaultRank = isEdit ? item.rank : itemCount + 1;

  const [form, setForm] = useState<FormState>({ name: "", description: "", rank: defaultRank });
  const [nameError, setNameError] = useState<string | undefined>();
  const image = useImageField();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      if (item) {
        setForm({ name: item.name, description: item.description ?? "", rank: item.rank });
        image.reset(
          item.imageKey && item.imageUrl ? { key: item.imageKey, url: item.imageUrl } : null
        );
      } else {
        setForm({ name: "", description: "", rank: itemCount + 1 });
        image.reset();
      }
      setNameError(undefined);
    }
  }, [isOpen, item, itemCount, image.reset]);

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
        rank: form.rank,
      };

      let result: ItemResult;
      if (isEdit) {
        result = await unwrap(
          updateItemAction({
            id: item.id,
            ...payload,
            removeImage,
          })
        );
      } else {
        result = await unwrap(createItemAction({ classerId, ...payload }));
      }

      onSuccess(result);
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
      title={isEdit ? "Edit Item" : "New Item"}
      content={
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="item-name" className="text-sm font-medium text-(--text-secondary)">
              Name
            </label>
            <TextInput
              id="item-name"
              value={form.name}
              onChange={(v) => setField("name", v)}
              placeholder="e.g. Inception, Chez Panisse…"
              disabled={submitting}
              autoFocus
            />
            {nameError && <p className="text-xs text-(--error)">{nameError}</p>}
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="item-description"
              className="text-sm font-medium text-(--text-secondary)"
            >
              Description
            </label>
            <Textarea
              id="item-description"
              value={form.description}
              onChange={(v) => setField("description", v)}
              placeholder="A note about this item (optional)"
              disabled={submitting}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="item-rank" className="text-sm font-medium text-(--text-secondary)">
              Rank
            </label>
            <Select
              value={String(form.rank)}
              onValueChange={(v) => setField("rank", Number(v))}
              disabled={submitting}
            >
              {Array.from({ length: maxRank }, (_, i) => i + 1).map((r) => (
                <SelectItem key={r} value={String(r)}>
                  {r}
                </SelectItem>
              ))}
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="item-image" className="text-sm font-medium text-(--text-secondary)">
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
                id="item-image"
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
