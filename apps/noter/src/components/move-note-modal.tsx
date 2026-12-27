"use client";

import { mutate } from "@/lib/local/live";
import type { Folder, Note } from "@/lib/types";
import { ActionModal } from "@jf/ui";
import { useState } from "react";
import { toast } from "sonner";
import { FolderTree } from "./folder-tree";

type Props = {
  note: Note;
  allFolders: Folder[];
  onClose: () => void;
};

export function MoveNoteModal({ note, allFolders, onClose }: Props) {
  const [error, setError] = useState("");

  async function pick(newParentFolderId: string | null) {
    setError("");
    try {
      await mutate().moveNote(note.id, newParentFolderId);
      toast.success("Note moved");
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong";
      setError(message);
      toast.error(message);
    }
  }

  return (
    <ActionModal
      isOpen={true}
      onClose={onClose}
      size="small"
      title={`Move "${note.title ?? "Untitled"}" to…`}
      content={
        <div>
          {error && <p className="text-sm text-(--error) mb-2">{error}</p>}
          <FolderTree
            folders={allFolders}
            currentParentFolderId={note.parentFolderId}
            onPick={pick}
          />
        </div>
      }
    />
  );
}
