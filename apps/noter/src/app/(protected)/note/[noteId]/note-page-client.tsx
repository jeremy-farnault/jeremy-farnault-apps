"use client";

import { Breadcrumb } from "@/components/breadcrumb";
import { ColorPicker } from "@/components/color-picker";
import { NoteActionsMenu } from "@/components/note-actions-menu";
import {
  EditorCharacterCount,
  FormattingToolbar,
  RichTextEditor,
  useNoteEditor,
} from "@/components/rich-text-editor";
import { useSaveThenRefresh } from "@/hooks/use-save-then-refresh";
import { createNote, updateNote } from "@/lib/actions";
import { OfflineError, retryWhenOnline, useOffline } from "@/lib/local/connection";
import { send } from "@/lib/local/live";
import { markNoteOpen } from "@/lib/local/open-notes";
import { DEFAULT_COLOR } from "@/lib/note-utils";
import type { Folder, Note } from "@/lib/types";
import { TextInput } from "@jf/ui";
import { CircleNotchIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

type Props = {
  note: Note;
  crumbs: { id: string; name: string; href?: string }[];
  allFolders: Folder[];
};

export function NotePageClient({ note, crumbs, allFolders }: Props) {
  const { run, schedule } = useSaveThenRefresh();
  const [noteId, setNoteId] = useState<string | null>(note?.id ?? null);
  const [title, setTitle] = useState(note?.title ?? "");
  const [body, setBody] = useState(note?.body ?? "");
  const [color, setColor] = useState(note?.backgroundColor ?? DEFAULT_COLOR);
  const [isSaving, setIsSaving] = useState(false);
  const editor = useNoteEditor(note.body, setBody, note.id ?? "");

  const noteIdRef = useRef<string | null>(note?.id ?? null);
  const titleRef = useRef(title);
  const bodyRef = useRef(body);
  const colorRef = useRef(color);
  const hasSavedRef = useRef(note !== null);

  titleRef.current = title;
  bodyRef.current = body;
  colorRef.current = color;

  useEffect(() => {
    noteIdRef.current = noteId;
  }, [noteId]);

  // Offline the note reads only. A save that couldn't leave keeps the text in the editor and
  // runs again once the connection is back (the latest one per open editor).
  const offline = useOffline();
  const retryKey = useRef(`editor-${crypto.randomUUID()}`).current;
  useEffect(() => {
    editor?.setEditable(!offline);
  }, [editor, offline]);

  // While it's open, pulls leave this note alone: the editor holds its newest text.
  useEffect(() => (noteId ? markNoteOpen(noteId) : undefined), [noteId]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: titleRef/bodyRef/noteIdRef are refs read at call time to avoid stale closures
  useEffect(() => {
    if (color === (note.backgroundColor ?? DEFAULT_COLOR)) return;
    const currentNoteId = noteIdRef.current;
    if (!currentNoteId) return;
    void run(() =>
      send(
        updateNote(currentNoteId, titleRef.current || null, bodyRef.current || null, color)
      ).catch((err) => {
        // The next content save sends the colour too; this one runs again by itself.
        if (err instanceof OfflineError) {
          retryWhenOnline(
            `${retryKey}-colour`,
            () =>
              void run(() =>
                send(
                  updateNote(
                    currentNoteId,
                    titleRef.current || null,
                    bodyRef.current || null,
                    colorRef.current
                  )
                ).catch(() => {})
              )
          );
        }
      })
    );
  }, [color]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: refs are read at call time; parentFolderId is intentionally excluded
  useEffect(() => {
    if (title === (note.title ?? "") && body === (note.body ?? "")) return;

    const hasContent = title.trim() || body.trim();
    if (!hasContent && noteIdRef.current === null) return;

    async function save() {
      setIsSaving(true);
      try {
        const currentNoteId = noteIdRef.current;
        if (currentNoteId === null) {
          const id = await send(
            createNote(
              note.parentFolderId,
              titleRef.current || null,
              bodyRef.current || null,
              colorRef.current
            )
          );
          setNoteId(id);
          noteIdRef.current = id;
          toast.success("Note created");
        } else {
          await send(
            updateNote(
              currentNoteId,
              titleRef.current || null,
              bodyRef.current || null,
              colorRef.current
            )
          );
        }
      } catch (err) {
        if (err instanceof OfflineError) {
          retryWhenOnline(retryKey, () => void run(save));
          return;
        }
        toast.error(err instanceof Error ? err.message : "Failed to save note");
      } finally {
        setIsSaving(false);
      }
    }

    if (!hasSavedRef.current) {
      hasSavedRef.current = true;
      void run(save);
      return;
    }

    // Not cleared on unmount: a save still waiting when the note closes still runs.
    schedule(save, 300);
  }, [title, body]);

  return (
    // Pinned to the viewport (minus the shell header, and the shell's mobile bottom
    // padding) so the editor owns the only scroll: the toolbar and actions stay put
    // while a long note scrolls underneath them.
    <div className="flex h-[calc(100dvh-7.5rem)] w-full flex-col px-4 pt-6 pb-6 md:h-[calc(100dvh-3.5rem)]">
      <div className="shrink-0">
        <Breadcrumb crumbs={crumbs} />
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4">
        <TextInput
          value={title}
          onChange={setTitle}
          disabled={offline}
          placeholder="Title"
          className="shrink-0 text-base font-semibold"
        />
        <RichTextEditor
          editor={editor}
          containerClassName="min-h-0 flex-1 overflow-y-auto rounded-control bg-(--lift-150) lift-edge"
        />
        <div className="flex shrink-0 flex-col gap-4">
          <FormattingToolbar editor={editor} noteId={note.id ?? ""} />
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <ColorPicker value={color} onChange={setColor} />
            <div className="flex items-center gap-2">
              <EditorCharacterCount editor={editor} />
              <NoteActionsMenu note={note} allFolders={allFolders} alwaysVisible />
              {isSaving && (
                <CircleNotchIcon size={14} className="animate-spin text-(--text-subtle)" />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
