"use client";

import { mutate } from "@/lib/local/live";
import { markNoteOpen } from "@/lib/local/open-notes";
import { DEFAULT_COLOR } from "@/lib/note-utils";
import type { Note } from "@/lib/types";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

const DEBOUNCE_MS = 300;

/**
 * The editor's autosave, for the note panel and the full-page note alike (Local First ticket
 * 19). Saves are local writes (the outbox sends them), so they never wait on the network and
 * work offline. A new note gets its id up front and is created by its first words; later edits
 * save 300 ms after typing stops, a colour at once, and whatever is still waiting when the
 * editor closes saves then. Saves run one after another, so an update never overtakes the
 * create.
 */
export function useNoteAutosave(note: Note | null, parentFolderId: string | null) {
  const id = useRef(note?.id ?? crypto.randomUUID()).current;
  const [created, setCreated] = useState(note !== null);
  const [title, setTitle] = useState(note?.title ?? "");
  const [body, setBody] = useState(note?.body ?? "");
  const [color, setColor] = useState(note?.backgroundColor ?? DEFAULT_COLOR);

  const latest = useRef({ title, body, color });
  latest.current = { title, body, color };
  const createdRef = useRef(created);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function saveNow() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    chain.current = chain.current.then(async () => {
      const { title, body, color } = latest.current;
      const fields = { title: title || null, body: body || null, backgroundColor: color };
      try {
        if (createdRef.current) {
          await mutate().updateNote(id, fields);
          return;
        }
        if (!title.trim() && !body.trim()) return;
        await mutate().createNote({ ...fields, parentFolderId }, id);
        createdRef.current = true;
        setCreated(true);
        toast.success("Note created");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to save note");
      }
    });
  }

  // Text: a new note's first words create it at once; after that, 300 ms after typing stops.
  // biome-ignore lint/correctness/useExhaustiveDependencies: saveNow reads refs at call time
  useEffect(() => {
    if (title === (note?.title ?? "") && body === (note?.body ?? "")) return;
    if (!createdRef.current) {
      saveNow();
      return;
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(saveNow, DEBOUNCE_MS);
  }, [title, body]);

  // Colour: at once (a note not created yet takes it along when it is).
  // biome-ignore lint/correctness/useExhaustiveDependencies: saveNow reads refs at call time
  useEffect(() => {
    if (color === (note?.backgroundColor ?? DEFAULT_COLOR)) return;
    if (createdRef.current) saveNow();
  }, [color]);

  // Closing never drops the last words typed.
  // biome-ignore lint/correctness/useExhaustiveDependencies: saveNow reads refs at call time
  useEffect(
    () => () => {
      if (timer.current) saveNow();
    },
    []
  );

  // While it's open, pulls leave this note alone: the editor holds its newest text.
  useEffect(() => markNoteOpen(id), [id]);

  return {
    /** Null until the note exists (reminders need a note to hang on). */
    noteId: created ? id : null,
    title,
    setTitle,
    body,
    setBody,
    color,
    setColor,
  };
}
