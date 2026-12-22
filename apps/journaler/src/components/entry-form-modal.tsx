"use client";

import {
  createEntryAction,
  generatePresignedUploadUrlAction,
  updateEntryAction,
} from "@/lib/actions";
import { ENTRY_CATEGORIES, RATINGS } from "@/lib/entry-input";
import type { EntryCategory } from "@/lib/queries";
import { errorMessage, unwrap } from "@jf/auth/action";
import {
  ActionModal,
  DatePicker,
  IMAGE_ACCEPT,
  Select,
  SelectItem,
  TextInput,
  Textarea,
  useImageField,
} from "@jf/ui";
import { today } from "@jf/ui/dates";
import { XIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { CardEntry } from "./entry-card";

type FormState = {
  title: string;
  category: EntryCategory | "";
  date: string;
  rating: string;
  comment: string;
};

type FormErrors = {
  title?: string;
  category?: string;
  date?: string;
};

type Props = {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (entry: CardEntry, isEdit: boolean) => void;
  entry?: CardEntry;
};

export function EntryFormModal({ isOpen, onClose, onSuccess, entry }: Props) {
  const isEdit = entry !== undefined;

  const [form, setForm] = useState<FormState>({
    title: "",
    category: "",
    date: today(),
    rating: "none",
    comment: "",
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const image = useImageField();
  const [submitting, setSubmitting] = useState(false);

  // Reset form when modal opens/closes
  useEffect(() => {
    if (isOpen) {
      if (entry) {
        setForm({
          title: entry.title,
          category: entry.category,
          date: entry.date,
          rating: entry.rating !== null ? String(entry.rating) : "none",
          comment: entry.comment ?? "",
        });
        image.reset(
          entry.imageKey && entry.imageUrl ? { key: entry.imageKey, url: entry.imageUrl } : null
        );
      } else {
        setForm({ title: "", category: "", date: today(), rating: "none", comment: "" });
        image.reset();
      }
      setErrors({});
    }
  }, [isOpen, entry, image.reset]);

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key as keyof FormErrors]) {
      setErrors((e) => ({ ...e, [key]: undefined }));
    }
  }

  function validate(): boolean {
    const next: FormErrors = {};
    if (!form.title.trim()) next.title = "Title is required";
    if (!form.category) next.category = "Category is required";
    if (!form.date) next.date = "Date is required";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit() {
    if (!validate()) return;

    setSubmitting(true);
    try {
      const { imageKey, removeImage } = await image.resolve((request) =>
        unwrap(generatePresignedUploadUrlAction(request))
      );

      const payload = {
        title: form.title.trim(),
        category: form.category as EntryCategory,
        date: form.date,
        comment: form.comment.trim() || null,
        rating: form.rating && form.rating !== "none" ? Number(form.rating) : null,
        imageKey,
      };

      let result: CardEntry;
      if (isEdit) {
        result = await unwrap(
          updateEntryAction({
            id: entry.id,
            ...payload,
            removeImage,
          })
        );
      } else {
        result = await unwrap(createEntryAction(payload));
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
      title={isEdit ? "Edit entry" : "Log entry"}
      content={
        <div className="flex flex-col gap-4">
          {/* Title */}
          <div className="flex flex-col gap-1">
            <label htmlFor="entry-title" className="text-sm font-medium text-(--text-secondary)">
              Title
            </label>
            <TextInput
              id="entry-title"
              value={form.title}
              onChange={(v) => setField("title", v)}
              placeholder="What did you watch, read, or play?"
              disabled={submitting}
            />
            {errors.title && <p className="text-xs text-(--error)">{errors.title}</p>}
          </div>

          {/* Category + Date row */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <p className="text-sm font-medium text-(--text-secondary)">Category</p>
              <Select
                value={form.category}
                onValueChange={(v) => setField("category", v as EntryCategory)}
                placeholder="Select category"
                disabled={submitting}
              >
                {ENTRY_CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </Select>
              {errors.category && <p className="text-xs text-(--error)">{errors.category}</p>}
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="entry-date" className="text-sm font-medium text-(--text-secondary)">
                Date
              </label>
              <DatePicker
                value={form.date}
                onChange={(v) => setField("date", v)}
                disabled={submitting}
                calendarAlign="end"
              />
              {errors.date && <p className="text-xs text-(--error)">{errors.date}</p>}
            </div>
          </div>

          {/* Rating */}
          <div className="flex flex-col gap-1">
            <p className="text-sm font-medium text-(--text-secondary)">Rating</p>
            <div className="flex gap-1">
              {RATINGS.map(String).map((r) => (
                <button
                  key={r}
                  type="button"
                  disabled={submitting}
                  onClick={() => setField("rating", form.rating === r ? "none" : r)}
                  className={`flex flex-1 items-center justify-center rounded-control py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    form.rating === r
                      ? "bg-(--text) text-(--text-inverse)"
                      : "bg-(--surface-150) text-(--text-secondary) hover:bg-(--surface-200)"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {/* Comment */}
          <div className="flex flex-col gap-1">
            <label htmlFor="entry-comment" className="text-sm font-medium text-(--text-secondary)">
              Comment
            </label>
            <Textarea
              id="entry-comment"
              value={form.comment}
              onChange={(v) => setField("comment", v)}
              placeholder="Any notes or thoughts…"
              disabled={submitting}
            />
          </div>

          {/* Image */}
          <div className="flex flex-col gap-2">
            <label htmlFor="entry-image" className="text-sm font-medium text-(--text-secondary)">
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
                  className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70"
                >
                  <XIcon size={14} weight="bold" />
                </button>
              </div>
            ) : (
              <input
                key={image.inputKey}
                id="entry-image"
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
