"use client";

import { generatePresignedUploadUrlAction } from "@/lib/actions";
import { toAvatarBlob } from "@/lib/avatar-image";
import type { PersonRow } from "@/lib/queries";
import { unwrap } from "@jf/auth/action";
import {
  ActionModal,
  COLOR_PALETTE,
  ColorPicker,
  IMAGE_ACCEPT,
  Select,
  SelectItem,
  TextInput,
  useImageField,
} from "@jf/ui";
import { TrashIcon, XIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PersonBubble } from "./person-bubble";

export type PersonFormValues = {
  arcId: string;
  name: string;
  color: string | null;
  avatarKey: string | null;
};

type Props = {
  arcs: { id: string; name: string; color: string | null }[];
  /** Absent when adding someone; present when editing them. */
  person?: PersonRow | undefined;
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (values: PersonFormValues) => Promise<void>;
  onDelete?: ((personId: string) => Promise<void>) | undefined;
};

/**
 * Adds or edits a person: name, arc, avatar and bubble colour in one save, since the
 * orbit shows all four as a single element.
 *
 * The avatar is uploaded straight to S3 from here, following the same presign-then-PUT
 * path the other apps use; only the resulting key reaches the server action.
 */
export function PersonFormModal({ arcs, person, isOpen, onClose, onSubmit, onDelete }: Props) {
  const isEdit = person !== undefined;

  const [name, setName] = useState("");
  const [arcId, setArcId] = useState<string>(arcs[0]?.id ?? "");
  const [color, setColor] = useState<string | null>(null);
  const avatar = useImageField();
  const [submitting, setSubmitting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  // Seeded at open so a cancelled edit never leaks into the next one.
  useEffect(() => {
    if (!isOpen) return;
    setName(person?.name ?? "");
    setArcId(person?.arcId ?? arcs[0]?.id ?? "");
    setColor(person?.color ?? null);
    avatar.reset(
      person?.avatarKey && person.avatarUrl
        ? { key: person.avatarKey, url: person.avatarUrl }
        : null
    );
    setConfirmingDelete(false);
  }, [isOpen, person, arcs, avatar.reset]);

  const arc = arcs.find((a) => a.id === arcId);

  const previewUrl = avatar.previewUrl;

  async function submit() {
    const trimmed = name.trim();
    if (!trimmed || !arcId || submitting) return;
    setSubmitting(true);
    try {
      const { imageKey: avatarKey } = await avatar.resolve(
        (request) => unwrap(generatePresignedUploadUrlAction(request)),
        toAvatarBlob
      );

      await onSubmit({ arcId, name: trimmed, color, avatarKey });
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  }

  async function remove() {
    if (!person || !onDelete || submitting) return;
    setSubmitting(true);
    try {
      await onDelete(person.id);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ActionModal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? "Edit person" : "Add a person"}
      size="small"
      content={
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            {/* The bubble previews exactly what the orbit and the lists will show. */}
            <div className="relative shrink-0">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt=""
                  className="h-14 w-14 rounded-full bg-(--surface-200) object-cover"
                />
              ) : (
                <PersonBubble
                  name={name || "?"}
                  avatarUrl={null}
                  color={color}
                  arcColor={arc?.color ?? null}
                  size={56}
                />
              )}
              {previewUrl && (
                <button
                  type="button"
                  onClick={avatar.remove}
                  disabled={submitting}
                  aria-label="Remove photo"
                  className="absolute -top-1 -right-1 grid h-6 w-6 place-items-center rounded-full bg-(--text) text-(--text-inverse) transition-transform active:scale-90 disabled:opacity-50"
                >
                  <XIcon size={12} weight="bold" />
                </button>
              )}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <TextInput value={name} onChange={setName} placeholder="Name" autoFocus />
              <input
                key={avatar.inputKey}
                type="file"
                accept={IMAGE_ACCEPT}
                disabled={submitting}
                onChange={avatar.pick}
                aria-label="Choose a photo"
                className="text-xs text-(--text-muted) file:mr-2 file:rounded-control file:border-0 file:bg-(--surface-150) file:px-2 file:py-1 file:text-xs file:text-(--text-secondary)"
              />
            </div>
          </div>

          {arcs.length > 1 && (
            <Select value={arcId} onValueChange={setArcId} placeholder="Choose an arc">
              {arcs.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </Select>
          )}

          {/* Colour only ever shows through on the initials, so it's hidden once there
              is a photo — picking it then would change nothing visible. */}
          {!previewUrl && (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-(--text-muted)">Bubble colour</span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setColor(null)}
                  aria-pressed={color === null}
                  title="Use the arc's colour"
                  style={{ backgroundColor: arc?.color ?? "var(--primary)" }}
                  className={
                    color === null
                      ? "h-6 w-6 shrink-0 rounded-full outline-2 outline-(--text) outline-offset-2"
                      : "h-6 w-6 shrink-0 rounded-full opacity-60"
                  }
                />
                <ColorPicker palette={COLOR_PALETTE} value={color} onChange={setColor} />
              </div>
            </div>
          )}

          {isEdit && onDelete && (
            <button
              type="button"
              onClick={() => {
                // Two-step: deleting takes their touch history and slot values with them.
                if (confirmingDelete) void remove();
                else setConfirmingDelete(true);
              }}
              onBlur={() => setConfirmingDelete(false)}
              disabled={submitting}
              className={
                confirmingDelete
                  ? "flex min-h-11 items-center gap-2 self-start rounded-control bg-(--red-500) px-3 text-sm font-medium text-(--text-on-strong-hue) active:scale-95 disabled:opacity-50"
                  : "flex min-h-11 items-center gap-2 self-start rounded-control px-3 text-sm text-(--text-muted) transition-colors hover:bg-(--surface-150) hover:text-(--red-500) disabled:opacity-50"
              }
            >
              <TrashIcon size={16} />
              {confirmingDelete ? "Delete them and their history?" : "Delete person"}
            </button>
          )}
        </div>
      }
      primaryButton={{
        label: isEdit ? "Save" : "Add",
        onClick: () => void submit(),
        loading: submitting,
        disabled: !name.trim() || !arcId,
      }}
      secondaryButton={{ label: "Cancel", onClick: onClose }}
    />
  );
}
