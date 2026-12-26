"use client";

import { mutate } from "@/lib/local/live";
import { ActionModal, TextInput } from "@jf/ui";
import { useState } from "react";
import { toast } from "sonner";

type Props = {
  parentFolderId: string | null;
  isOpen: boolean;
  onClose: () => void;
};

export function NewFolderButton({ parentFolderId, isOpen, onClose }: Props) {
  const [name, setName] = useState("");

  async function handleSubmit() {
    if (!name.trim()) return;
    try {
      await mutate().createFolder({ parentFolderId: parentFolderId, name: name });
      toast.success("Folder created");
      setName("");
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong";
      toast.error(message);
    }
  }

  function handleClose() {
    setName("");
    onClose();
  }

  return (
    <ActionModal
      isOpen={isOpen}
      onClose={handleClose}
      size="small"
      title="New folder"
      content={<TextInput value={name} onChange={setName} placeholder="Folder name" />}
      primaryButton={{
        label: "Create",
        onClick: handleSubmit,
      }}
      secondaryButton={{
        label: "Cancel",
        onClick: handleClose,
      }}
    />
  );
}
