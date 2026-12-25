"use client";

import { useSaveThenRefresh } from "@/hooks/use-save-then-refresh";
import { createNote, updateNote } from "@/lib/actions";
import { OfflineError, retryWhenOnline, useOffline } from "@/lib/local/connection";
import { send } from "@/lib/local/live";
import { markNoteOpen } from "@/lib/local/open-notes";
import { DEFAULT_COLOR } from "@/lib/note-utils";
import type { Note } from "@/lib/types";
import { ActionModal, TextInput } from "@jf/ui";
import { CircleNotchIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ColorPicker } from "./color-picker";
import {
  EditorCharacterCount,
  FormattingToolbar,
  RichTextEditor,
  useNoteEditor,
} from "./rich-text-editor";

type Props = {
  note: Note | null;
  parentFolderId: string | null;
  onClose: () => void;
};

export function NotePanel({ note, parentFolderId, onClose }: Props) {
  const { run, schedule } = useSaveThenRefresh();
  const [noteId, setNoteId] = useState<string | null>(note?.id ?? null);
  const [title, setTitle] = useState(note?.title ?? "");
  const [body, setBody] = useState(note?.body ?? "");
  const [color, setColor] = useState(note?.backgroundColor ?? DEFAULT_COLOR);
  const [isSaving, setIsSaving] = useState(false);
  const editor = useNoteEditor(note?.body ?? null, setBody, note?.id ?? "");

  // Ref mirrors state so async callbacks always read the latest value without stale closures
  const noteIdRef = useRef<string | null>(note?.id ?? null);
  const titleRef = useRef(title);
  const bodyRef = useRef(body);
  const colorRef = useRef(color);
  // Existing notes are already saved; new notes need an immediate first save
  const hasSavedRef = useRef(note !== null);
  // Prevent concurrent createNote calls when server action is slow
  const isCreatingRef = useRef(false);

  // Keep refs in sync each render (safe: idempotent, not a side-effect)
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

  // Color change: save immediately (only once note exists)
  // biome-ignore lint/correctness/useExhaustiveDependencies: titleRef/bodyRef/noteIdRef are refs read at call time to avoid stale closures
  useEffect(() => {
    if (color === (note?.backgroundColor ?? DEFAULT_COLOR)) return;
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

  // Content change: first change fires immediately, subsequent changes debounce at 300ms
  // biome-ignore lint/correctness/useExhaustiveDependencies: refs are read at call time; parentFolderId is intentionally excluded — parentFolderId is fixed for the panel's lifetime and must not re-trigger save logic
  useEffect(() => {
    if (title === (note?.title ?? "") && body === (note?.body ?? "")) return;

    const hasContent = title.trim() || body.trim();
    if (!hasContent && noteIdRef.current === null) return;

    async function save() {
      setIsSaving(true);
      try {
        const currentNoteId = noteIdRef.current;
        if (currentNoteId === null) {
          if (isCreatingRef.current) return;
          isCreatingRef.current = true;
          const sentTitle = titleRef.current;
          const sentBody = bodyRef.current;
          const id = await send(
            createNote(parentFolderId, sentTitle || null, sentBody || null, colorRef.current)
          );
          isCreatingRef.current = false;
          setNoteId(id);
          noteIdRef.current = id;
          // If user typed more while the create was in-flight, save those changes now
          if (titleRef.current !== sentTitle || bodyRef.current !== sentBody) {
            await send(
              updateNote(id, titleRef.current || null, bodyRef.current || null, colorRef.current)
            );
          }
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
        isCreatingRef.current = false;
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
      // First change on a new note: fire immediately (Promise survives unmount)
      hasSavedRef.current = true;
      void run(save);
      return;
    }

    // Not cleared on unmount: a save still waiting when the note closes still runs.
    schedule(save, 300);
  }, [title, body]);

  const content = (
    <div className="flex flex-col gap-4 flex-1 min-h-0">
      <div className="shrink-0 pr-10 sm:pr-0">
        <TextInput
          value={title}
          onChange={setTitle}
          disabled={offline}
          placeholder="Title"
          className="text-base font-semibold"
        />
      </div>
      <RichTextEditor
        editor={editor}
        containerClassName="flex-1 min-h-0 rounded-control overflow-hidden sm:overflow-y-auto sm:min-h-[200px] sm:max-h-[60vh]"
        className="h-full overflow-y-auto sm:h-auto sm:min-h-[200px]"
      />
      <div className="shrink-0 flex flex-col gap-4">
        <FormattingToolbar editor={editor} noteId={noteId ?? ""} />
        <ColorPicker value={color} onChange={setColor} />
        {/* Its own row in the modal's bottom-right corner, clear of the colour swatches. The
            saving spinner keeps it company, where it used to sit absolutely positioned. */}
        <div className="flex items-center justify-end gap-2">
          <EditorCharacterCount editor={editor} />
          {isSaving && <CircleNotchIcon size={14} className="animate-spin text-(--text-subtle)" />}
        </div>
      </div>
    </div>
  );

  return (
    <ActionModal isOpen onClose={onClose} size="large" content={content} borderColor={color} />
  );
}
