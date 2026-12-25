"use client";

import { archiveFolder, deleteFolder, updateFolderColor } from "@/lib/actions";
import { write } from "@/lib/local/live";
import { DEFAULT_COLOR } from "@/lib/note-utils";
import type { Folder } from "@/lib/types";
import {
  ActionModal,
  CardActionButton,
  CardActions,
  ConfirmDialog,
  cn,
  iconButtonClass,
} from "@jf/ui";
import {
  ArchiveIcon,
  FolderOpenIcon,
  PaletteIcon,
  PencilIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ColorPicker } from "./color-picker";
import { MoveFolderModal } from "./move-folder-modal";
import { OfflineLock } from "./offline-lock";
import { useOptimisticItems } from "./optimistic-items";
import { RenameFolderModal } from "./rename-folder-modal";

type Props = {
  folder: Folder;
  allFolders: Folder[];
  menuVisible?: boolean;
  hideDelete?: boolean;
  /** The card under the menu has a strong fill: see `NoteCard`. */
  strongFill?: boolean;
};

export function FolderActionsMenu({
  folder,
  allFolders,
  menuVisible,
  hideDelete,
  strongFill,
}: Props) {
  const [modal, setModal] = useState<"rename" | "move" | "color" | "archive" | "delete" | null>(
    null
  );
  const shouldMount = modal !== null || (menuVisible ?? true);
  const [isPending, startTransition] = useTransition();
  const applyOptimistic = useOptimisticItems();

  function handleArchiveConfirm() {
    setModal(null);
    startTransition(async () => {
      applyOptimistic({ type: "remove-folder", folderId: folder.id });
      try {
        await write(archiveFolder(folder.id));
        toast.success("Folder archived");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  async function handleDeleteConfirm() {
    await write(deleteFolder(folder.id));
    toast.success("Folder deleted");
  }

  function handleColorChange(color: string) {
    const newColor = color === DEFAULT_COLOR ? null : color;
    startTransition(async () => {
      try {
        await write(updateFolderColor(folder.id, newColor));
        setModal(null);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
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
        <OfflineLock>
          <CardActions pinned={!!modal} className="flex flex-row items-center gap-1">
            <CardActionButton
              label="Rename"
              tooltip="Rename"
              className={iconBtnClass}
              icon={<PencilIcon size={14} />}
              onClick={() => setModal("rename")}
            />
            <CardActionButton
              label="Move"
              tooltip="Move"
              className={iconBtnClass}
              icon={<FolderOpenIcon size={14} />}
              onClick={() => setModal("move")}
            />
            <CardActionButton
              label="Change color"
              tooltip="Color"
              className={iconBtnClass}
              icon={<PaletteIcon size={14} />}
              onClick={() => setModal("color")}
            />
            <CardActionButton
              label="Archive"
              tooltip="Archive"
              className={iconBtnClass}
              disabled={isPending}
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
        </OfflineLock>
      )}

      {modal === "rename" && <RenameFolderModal folder={folder} onClose={() => setModal(null)} />}
      {modal === "move" && (
        <MoveFolderModal folder={folder} allFolders={allFolders} onClose={() => setModal(null)} />
      )}

      <ActionModal
        isOpen={modal === "color"}
        onClose={() => setModal(null)}
        size="small"
        title="Folder color"
        content={<ColorPicker value={folder.color ?? DEFAULT_COLOR} onChange={handleColorChange} />}
      />

      <ConfirmDialog
        isOpen={modal === "archive"}
        onClose={() => setModal(null)}
        title="Archive folder"
        paragraph="This will move the folder and its contents to your archive."
        confirmLabel="Archive"
        destructive={false}
        onConfirm={async () => handleArchiveConfirm()}
      />

      <ConfirmDialog
        isOpen={modal === "delete"}
        onClose={() => setModal(null)}
        title="Delete folder"
        paragraph={`Delete "${folder.name}" and all its contents? This cannot be undone.`}
        onConfirm={handleDeleteConfirm}
      />
    </>
  );
}
