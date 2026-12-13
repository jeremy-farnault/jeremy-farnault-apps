"use client";

import { deleteNote, restoreNote } from "@/lib/actions";
import type { Note } from "@/lib/queries";
import { unwrap } from "@jf/auth/action";
import { ActionModal, cn, isDarkSurface } from "@jf/ui";
import { renderToHtml } from "@jf/ui/rich-text";
import { ArrowCounterClockwiseIcon, DotsThreeVerticalIcon, TrashIcon } from "@phosphor-icons/react";
import { type CSSProperties, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

type Props = {
  note: Note;
};

function getBorderColor(color: string): string {
  if (color.includes("-600)")) return color.replace("-600)", "-800)");
  return color.replace("-400)", "-600)");
}

export function ArchivedNoteCard({ note }: Props) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [isPending, startTransition] = useTransition();

  // dark-mode-fixed: the fallback colour for an archived note, a fixed swatch like stored ones.
  const bgColor = note.backgroundColor ?? "var(--grey-400)";
  const borderColor = getBorderColor(bgColor);
  // A strong (`-600` Blue, Purple or Red Dark) fill is dark in light mode. In dark mode every
  // card is dark (see `.note-fill`), and the `--strong-fill-*` tokens fall back to the roles.
  const strongFill = isDarkSurface(bgColor);
  const textStrong = strongFill ? "var(--strong-fill-text)" : "var(--text)";
  const textSoft = strongFill ? "var(--strong-fill-text-soft)" : "var(--text-secondary)";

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
        await unwrap(restoreNote(note.id));
        toast.success("Note restored");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  const iconBtnClass = cn(
    "flex h-7 w-7 items-center justify-center rounded-lg",
    strongFill
      ? "bg-(--strong-fill-chip) hover:bg-(--strong-fill-chip-hover) text-(--strong-fill-text)"
      : "bg-(--surface-150) hover:bg-(--surface-200) text-(--text-secondary)"
  );

  return (
    <>
      <div
        className="note-fill relative flex h-[150px] flex-col rounded-[22px] border p-4 shadow-sm"
        style={
          {
            "--note-fill": bgColor,
            "--note-border": borderColor,
            opacity: isPending ? 0.5 : 1,
          } as CSSProperties
        }
      >
        <div
          className="flex-1 overflow-hidden pointer-events-none"
          style={{ maskImage: "linear-gradient(to bottom, black 60%, transparent 100%)" }}
        >
          {note.title && (
            <div className="mb-1 min-w-0 w-full">
              <span
                className="text-base font-semibold truncate block"
                style={{ color: textStrong }}
              >
                {note.title}
              </span>
            </div>
          )}
          {note.body && (
            <div
              className="jf-rich-text note-card-body text-sm"
              style={{ color: textSoft }}
              // biome-ignore lint/security/noDangerouslySetInnerHtml: renderToHtml escapes text and attributes and emits only fixed tags (see @jf/ui rich-text)
              dangerouslySetInnerHTML={{ __html: renderToHtml(note.body) }}
            />
          )}
        </div>

        <div className="flex items-center justify-end">
          <div ref={menuRef} className="flex items-center" style={{ position: "relative" }}>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                setMenuOpen((o) => !o);
              }}
              aria-label="Note actions"
              style={{ color: textSoft }}
              className={cn(
                "flex h-7 w-7 items-center justify-center rounded-lg",
                strongFill ? "hover:bg-(--strong-fill-chip)" : "hover:bg-(--surface-150)"
              )}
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

      <ActionModal
        isOpen={showDelete}
        onClose={() => setShowDelete(false)}
        size="small"
        title="Delete note"
        paragraph={`Permanently delete "${note.title ?? "Untitled"}"? This cannot be undone.`}
        primaryButton={{
          label: "Delete",
          loading: isPending,
          onClick: () => {
            startTransition(async () => {
              try {
                await unwrap(deleteNote(note.id));
                toast.success("Note deleted");
                setShowDelete(false);
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Something went wrong");
              }
            });
          },
        }}
        secondaryButton={{
          label: "Cancel",
          onClick: () => setShowDelete(false),
        }}
      />
    </>
  );
}
