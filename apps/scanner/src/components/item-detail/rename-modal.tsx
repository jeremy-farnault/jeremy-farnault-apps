"use client";

import { ActionModal, TextInput } from "@jf/ui";
import { useEffect, useState } from "react";
import { toast } from "sonner";

export function RenameModal({
  isOpen,
  onClose,
  name,
  onSave,
}: {
  isOpen: boolean;
  onClose: () => void;
  name: string;
  onSave: (name: string) => Promise<void>;
}) {
  const [value, setValue] = useState(name);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (isOpen) setValue(name);
  }, [isOpen, name]);

  async function save() {
    if (!value.trim() || saving) return;
    setSaving(true);
    try {
      await onSave(value.trim());
      onClose();
    } catch {
      toast.error("Couldn't rename it. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ActionModal
      isOpen={isOpen}
      onClose={onClose}
      title="Rename"
      size="small"
      content={<TextInput value={value} onChange={setValue} placeholder="Name" autoFocus />}
      primaryButton={{
        label: "Save",
        onClick: () => void save(),
        loading: saving,
        disabled: !value.trim(),
      }}
      secondaryButton={{ label: "Cancel", onClick: onClose }}
    />
  );
}
