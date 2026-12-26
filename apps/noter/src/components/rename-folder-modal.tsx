"use client";

import { mutate } from "@/lib/local/live";
import type { Folder } from "@/lib/types";
import { ActionModal, TextInput } from "@jf/ui";
import { useState } from "react";
import { toast } from "sonner";

type Props = {
  folder: Folder;
  onClose: () => void;
};

export function RenameFolderModal({ folder, onClose }: Props) {
  const [name, setName] = useState(folder.name);

  async function handleConfirm() {
    if (!name.trim()) return;
    try {
      await mutate().renameFolder(folder.id, name);
      toast.success("Folder renamed");
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    }
  }

  return (
    <ActionModal
      isOpen={true}
      onClose={onClose}
      size="small"
      title="Rename folder"
      content={<TextInput value={name} onChange={setName} placeholder="Folder name" />}
      primaryButton={{
        label: "Save",
        onClick: handleConfirm,
      }}
      secondaryButton={{
        label: "Cancel",
        onClick: onClose,
      }}
    />
  );
}
