"use client";

import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import { ActionModal } from "./action-modal";

interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  paragraph?: string;
  /** Richer body than `paragraph`, e.g. the name in bold or a warning. */
  content?: ReactNode;
  /** The confirm button's label. */
  confirmLabel?: string;
  cancelLabel?: string;
  /** A red confirm button, for an action that destroys something. On by default. */
  destructive?: boolean;
  /** When the action can't run (the warning in `content` says why). */
  disabled?: boolean | undefined;
  /**
   * The action. While it runs the button spins; when it resolves the dialog closes; when it
   * throws, its message shows as a toast and the dialog stays open to retry.
   */
  onConfirm: () => Promise<unknown>;
}

/** "Are you sure?" before an action, with the pending state and the error handled. */
export function ConfirmDialog({
  isOpen,
  onClose,
  title,
  paragraph,
  content,
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  destructive = true,
  disabled,
  onConfirm,
}: ConfirmDialogProps) {
  const [pending, setPending] = useState(false);

  async function confirm() {
    setPending(true);
    try {
      await onConfirm();
      onClose();
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : "Something went wrong");
    } finally {
      setPending(false);
    }
  }

  return (
    <ActionModal
      isOpen={isOpen}
      onClose={() => {
        if (!pending) onClose();
      }}
      size="small"
      title={title}
      {...(paragraph ? { paragraph } : {})}
      {...(content ? { content } : {})}
      primaryButton={{
        label: confirmLabel,
        loading: pending,
        destructive,
        ...(disabled ? { disabled } : {}),
        onClick: () => void confirm(),
      }}
      secondaryButton={{ label: cancelLabel, onClick: onClose }}
    />
  );
}
