"use client";

import { ConfirmDialog } from "@jf/ui";

export function DeleteItemModal({
  isOpen,
  onClose,
  name,
  reason,
  onConfirm,
}: {
  isOpen: boolean;
  onClose: () => void;
  name: string;
  /** "last-link": reached by removing the item's only link. */
  reason: "all" | "last-link";
  onConfirm: () => Promise<void>;
}) {
  return (
    <ConfirmDialog
      isOpen={isOpen}
      onClose={onClose}
      title={`Delete ${name}?`}
      paragraph={
        reason === "last-link"
          ? "This is the item's only link, so removing it deletes the item and its price history."
          : "Its links and their price history will be deleted too."
      }
      onConfirm={onConfirm}
    />
  );
}
