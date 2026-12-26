"use client";

import type { Folder, Note } from "@/lib/types";
import { NoteCard } from "./note-card";

type Props = {
  notes: Note[];
  allFolders: Folder[];
  onNoteClick: (note: Note) => void;
  onFolderLinkClick: () => void;
  /** The server didn't answer: these are the device's own results. */
  degraded: boolean;
  query: string;
};

export function SearchResults({
  notes,
  allFolders,
  onNoteClick,
  onFolderLinkClick,
  degraded,
  query,
}: Props) {
  const chip = degraded && (
    <p className="mb-4 inline-flex rounded-control border border-(--border) bg-(--lift-150) px-3 py-1 text-xs text-(--text-muted)">
      Offline — searching notes on this device
    </p>
  );

  if (notes.length === 0) {
    return (
      <>
        {chip}
        <p>No results for &ldquo;{query}&rdquo;.</p>
      </>
    );
  }

  return (
    <>
      {chip}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {notes.map((note) => (
          <NoteCard
            key={note.id}
            note={note}
            allFolders={allFolders}
            onNoteClick={onNoteClick}
            onFolderLinkClick={onFolderLinkClick}
            showFolderLink
            parentFolderId={note.parentFolderId}
          />
        ))}
      </div>
    </>
  );
}
