"use client";

import { useArchiveView, useNoteView } from "@/lib/local/hooks";
import { parseView } from "@/lib/local/router";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { ArchiveGrid } from "./archive-grid";
import { Breadcrumb } from "./breadcrumb";
import { ItemsGrid } from "./items-grid";
import { Missing, SkeletonGrid } from "./view-states";

// The note page's editor (TipTap) loads only when a note is opened full page.
const NotePageClient = dynamic(
  () => import("@/app/(protected)/note/[noteId]/note-page-client").then((m) => m.NotePageClient),
  { ssr: false, loading: () => <SkeletonGrid /> }
);

/**
 * Every Noter page: one static shell that reads the device's store and shows the view the URL
 * names. Moving around changes the URL in place (`navigate`), so no page comes from the server.
 */
export function NoterApp() {
  const view = parseView(usePathname());
  if (!view) return <Missing what="page" />;
  switch (view.kind) {
    case "folder":
      // Keyed: a folder's grid starts fresh (search, open panel) like a page did.
      return <ItemsGrid key={view.folderId ?? "root"} folderId={view.folderId} />;
    case "archive":
      return <ArchiveView />;
    case "note":
      return <NoteView key={view.noteId} noteId={view.noteId} />;
  }
}

function ArchiveView() {
  const archive = useArchiveView();
  if (archive.status !== "ready") return <SkeletonGrid />;
  return (
    <ArchiveGrid
      folders={archive.folders}
      notes={archive.notes}
      breadcrumb={<Breadcrumb crumbs={[{ id: "archive", name: "Archive", href: "/archive" }]} />}
    />
  );
}

function NoteView({ noteId }: { noteId: string }) {
  const view = useNoteView(noteId);
  if (view.status === "missing") return <Missing what="note" />;
  if (view.status !== "ready") return <SkeletonGrid />;
  return <NotePageClient note={view.note} crumbs={view.crumbs} allFolders={view.allFolders} />;
}
