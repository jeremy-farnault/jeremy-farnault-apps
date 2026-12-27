"use client";

import { XIcon } from "@phosphor-icons/react";
import { type ReactNode, useEffect, useRef } from "react";

/**
 * A panel that slides up from the bottom of the screen, over a dimmed page. Built on the
 * native dialog, so focus stays inside, Escape closes it and the page behind can't be
 * clicked. Tapping the dimmed page closes it too.
 */
export function BottomSheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the dialog closes on Escape natively.
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(event) => {
        // A click on the dialog itself (not its content) is a click on the dimmed page.
        if (event.target === ref.current) onClose();
      }}
      className="voter-sheet mx-auto mt-auto mb-0 w-full max-w-xl rounded-t-card bg-(--surface-raised) p-0 text-(--text) backdrop:bg-black/50"
    >
      <div className="flex flex-col gap-4 px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto h-1 w-10 rounded-full voter-well" aria-hidden />
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-1.5 text-(--text-muted) hover:text-(--text)"
          >
            <XIcon size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
