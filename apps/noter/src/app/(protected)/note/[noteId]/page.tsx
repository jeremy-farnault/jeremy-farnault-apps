import { getAllFolders, getFolderCrumbs, getNoteById } from "@/lib/queries";
import { requireUserId } from "@jf/auth";
import { notFound } from "next/navigation";
import { NotePageClient } from "./note-page-client";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function NotePage({
  params,
}: {
  params: Promise<{ noteId: string }>;
}) {
  const { noteId } = await params;
  if (!UUID_RE.test(noteId)) notFound();

  const userId = await requireUserId("noter");

  const [note, allFolders] = await Promise.all([
    getNoteById(userId, noteId),
    getAllFolders(userId),
  ]);
  if (!note) notFound();
  const crumbs = note.parentFolderId ? getFolderCrumbs(note.parentFolderId, allFolders) : [];

  return <NotePageClient note={note} crumbs={crumbs} allFolders={allFolders} />;
}
