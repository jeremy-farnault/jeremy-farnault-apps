"use client";

import { getDescendantIds } from "@/lib/folder-utils";
import { mutate } from "@/lib/local/live";
import type { Folder } from "@/lib/types";
import { ActionModal } from "@jf/ui";
import { useState } from "react";
import { toast } from "sonner";
import { FolderTree } from "./folder-tree";

type Props = {
  folder: Folder;
  allFolders: Folder[];
  onClose: () => void;
};

export function MoveFolderModal({ folder, allFolders, onClose }: Props) {
  const [error, setError] = useState("");

  const excludedIds = new Set(getDescendantIds(folder.id, allFolders));
  const allowed = allFolders.filter((f) => !excludedIds.has(f.id));

  async function pick(newParentFolderId: string | null) {
    setError("");
    try {
      await mutate().moveFolder(folder.id, newParentFolderId);
      toast.success("Folder moved");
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
      title={`Move "${folder.name}" to…`}
      content={
        <div>
          {error && <p className="text-sm text-(--error) mb-2">{error}</p>}
          <FolderTree
            folders={allowed}
            currentParentFolderId={folder.parentFolderId}
            onPick={pick}
          />
        </div>
      }
    />
  );
}
