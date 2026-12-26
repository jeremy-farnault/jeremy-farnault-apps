"use client";

import { mutate } from "@/lib/local/live";
import type { Folder, Note } from "@/lib/types";
import { CardActionButton, CardActions, ConfirmDialog, cn, iconButtonClass } from "@jf/ui";
import {
  ArchiveIcon,
  FolderOpenIcon,
  LinkIcon,
  PushPinIcon,
  PushPinSlashIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { useState } from "react";
import { toast } from "sonner";
import { MoveNoteModal } from "./move-note-modal";

type Props = {
  note: Note;
  allFolders: Folder[];
  alwaysVisible?: boolean;
  menuVisible?: boolean;
  hideDelete?: boolean;
  /** The card under the menu has a strong fill: see `NoteCard`. */
  strongFill?: boolean;
};

export function NoteActionsMenu({
  note,
  allFolders,
  alwaysVisible,
  menuVisible,
  hideDelete,
  strongFill,
}: Props) {
  const [modal, setModal] = useState<"move" | "delete" | "archive" | null>(null);
  const shouldMount = alwaysVisible || modal !== null || (menuVisible ?? true);
  const pinned = note.pinned;

  function handleCopyLink() {
    navigator.clipboard
      .writeText(`${window.location.origin}/note/${note.id}`)
      .then(() => toast.success("Link copied"))
      .catch(() => toast.error("Failed to copy link"));
  }

  // The absolute value from the device's row, never a toggle: a replay can't flip it back.
  async function handleTogglePin() {
    try {
      await mutate().setNotePinned(note.id, !pinned);
      toast.success(pinned ? "Note unpinned" : "Note pinned");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    }
  }

  async function handleArchiveConfirm() {
    setModal(null);
    try {
      await mutate().archiveNote(note.id);
      toast.success("Note archived");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    }
  }

  async function handleDeleteConfirm() {
    await mutate().deleteNote(note.id);
    toast.success("Note deleted");
  }

  const iconBtnClass = cn(
    iconButtonClass(),
    strongFill
      ? "bg-(--strong-fill-chip) hover:bg-(--strong-fill-chip-hover) text-(--strong-fill-text)"
      : "bg-(--surface-150) hover:bg-(--surface-200) text-(--text-secondary)"
  );

  return (
    <>
      {shouldMount && (
        <CardActions pinned={alwaysVisible || !!modal} className="flex flex-row items-center gap-1">
          <CardActionButton
            label="Copy link"
            tooltip="Copy link"
            className={iconBtnClass}
            icon={<LinkIcon size={14} />}
            onClick={handleCopyLink}
          />
          <CardActionButton
            label="Move"
            tooltip="Move"
            className={iconBtnClass}
            icon={<FolderOpenIcon size={14} />}
            onClick={() => setModal("move")}
          />
          <CardActionButton
            label={pinned ? "Unpin" : "Pin"}
            tooltip={pinned ? "Unpin" : "Pin"}
            className={iconBtnClass}
            icon={pinned ? <PushPinSlashIcon size={14} /> : <PushPinIcon size={14} />}
            onClick={handleTogglePin}
          />
          <CardActionButton
            label="Archive"
            tooltip="Archive"
            className={iconBtnClass}
            icon={<ArchiveIcon size={14} />}
            onClick={() => setModal("archive")}
          />
          {!hideDelete && (
            <CardActionButton
              label="Delete"
              tooltip="Delete"
              className={iconBtnClass}
              icon={<TrashIcon size={14} />}
              onClick={() => setModal("delete")}
            />
          )}
        </CardActions>
      )}

      {modal === "move" && (
        <MoveNoteModal note={note} allFolders={allFolders} onClose={() => setModal(null)} />
      )}

      <ConfirmDialog
        isOpen={modal === "archive"}
        onClose={() => setModal(null)}
        title="Archive note"
        paragraph="This will move the note to your archive."
        confirmLabel="Archive"
        destructive={false}
        onConfirm={async () => handleArchiveConfirm()}
      />

      <ConfirmDialog
        isOpen={modal === "delete"}
        onClose={() => setModal(null)}
        title="Delete note"
        paragraph={`Permanently delete "${note.title ?? "Untitled"}"? This cannot be undone.`}
        onConfirm={handleDeleteConfirm}
      />
    </>
  );
}
