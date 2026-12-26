"use client";

import { deleteFolder, restoreFolder } from "@/lib/actions";
import { write } from "@/lib/local/live";
import type { Folder } from "@/lib/types";
import { ConfirmDialog, cardClass, cn, iconButtonClass } from "@jf/ui";
import {
  ArrowCounterClockwiseIcon,
  DotsThreeVerticalIcon,
  FolderIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { OfflineLock } from "./offline-lock";

type Props = {
  folder: Folder;
};

export function ArchivedFolderCard({ folder }: Props) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!menuOpen) return;
    function handleClick(e: MouseEvent) {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [menuOpen]);

  function handleRestore() {
    setMenuOpen(false);
    startTransition(async () => {
      try {
        await write(restoreFolder(folder.id));
        toast.success("Folder restored");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  const iconBtnClass = iconButtonClass({ variant: "soft" });

  return (
    <>
      <OfflineLock>
        <div
          className={cn(cardClass("tile"), "relative h-[150px] hover:bg-(--surface-200)")}
          style={{ opacity: isPending ? 0.5 : 1 }}
        >
          <div className="flex flex-1 flex-col">
            <div className="flex items-center gap-2">
              <FolderIcon size={20} className="shrink-0 text-(--text-secondary)" />
              <span className="text-sm font-semibold text-(--text) truncate">{folder.name}</span>
            </div>
          </div>

          <div className="flex justify-end mt-2">
            <div ref={menuRef} className="flex items-center" style={{ position: "relative" }}>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  setMenuOpen((o) => !o);
                }}
                aria-label="Folder actions"
                className={iconButtonClass()}
              >
                <DotsThreeVerticalIcon size={16} />
              </button>
              {menuOpen && (
                <div className="absolute right-full top-0 flex flex-row items-center gap-1 pr-1">
                  <button
                    type="button"
                    onClick={handleRestore}
                    disabled={isPending}
                    aria-label="Restore"
                    className={iconBtnClass}
                  >
                    <ArrowCounterClockwiseIcon size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setShowDelete(true);
                    }}
                    aria-label="Delete"
                    className={iconBtnClass}
                  >
                    <TrashIcon size={14} />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <ConfirmDialog
          isOpen={showDelete}
          onClose={() => setShowDelete(false)}
          title="Delete folder"
          paragraph={`Permanently delete "${folder.name}" and all its contents? This cannot be undone.`}
          onConfirm={async () => {
            await write(deleteFolder(folder.id));
            toast.success("Folder deleted");
          }}
        />
      </OfflineLock>
    </>
  );
}
