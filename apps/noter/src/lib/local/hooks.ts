"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { computeFolderEffectiveDates, getFolderCrumbs } from "../folder-utils";
import type { SortOption } from "../grid-utils";
import type { Folder } from "../types";
import { type LocalNote, localDb } from "./db";
import { useFirstPullSettled } from "./live";
import { localAllFolders, localAllNotes, localArchived, localFolderContents } from "./queries";

// The screens' reads: live queries over the device's store, re-run whenever a pull changes it.
//
// Each returns `status`: "loading" while the store hasn't answered or has never been filled
// (a first visit waits for its first pull), "missing" once this page's first pull has settled
// without the row, "ready" otherwise.

export type Crumb = { id: string; name: string; href?: string };

type Loaded<T> = { status: "loading" } | { status: "missing" } | ({ status: "ready" } & T);

function statusOf(found: boolean | undefined, hydrated: boolean | undefined, settled: boolean) {
  if (found === undefined || (!hydrated && !settled)) return "loading" as const;
  if (!found) return settled ? ("missing" as const) : ("loading" as const);
  return "ready" as const;
}

function loaded<T extends object>(
  status: "loading" | "missing" | "ready",
  data: T | null | undefined
): Loaded<T> {
  if (status === "ready" && data) return { status, ...data };
  return status === "missing" ? { status } : { status: "loading" };
}

const hydrated = async () => (await localDb().getMeta("syncCursor")) !== undefined;

export function useFolderView(folderId: string | null): Loaded<{
  folders: Folder[];
  notes: LocalNote[];
  allFolders: Folder[];
  crumbs: Crumb[];
  folderEffectiveDates: Record<string, number>;
}> {
  const settled = useFirstPullSettled();
  const data = useLiveQuery(async () => {
    const db = localDb();
    const [contents, allFolders, allNotes, folder, isHydrated] = await Promise.all([
      localFolderContents(db, folderId),
      localAllFolders(db),
      localAllNotes(db),
      folderId ? db.folders.get(folderId) : null,
      hydrated(),
    ]);
    // The folder itself joins the list: an archived folder isn't in allFolders.
    const crumbs = folderId && folder ? getFolderCrumbs(folderId, [folder, ...allFolders]) : [];
    return {
      ...contents,
      allFolders,
      crumbs,
      folderEffectiveDates: computeFolderEffectiveDates(allFolders, allNotes),
      found: folderId === null || folder !== undefined,
      isHydrated,
    };
  }, [folderId]);
  const status = statusOf(data?.found, data?.isHydrated, settled);
  return loaded(status, data);
}

export function useNoteView(noteId: string): Loaded<{
  note: LocalNote;
  allFolders: Folder[];
  crumbs: Crumb[];
}> {
  const settled = useFirstPullSettled();
  const data = useLiveQuery(async () => {
    const db = localDb();
    const [note, everyFolder, isHydrated] = await Promise.all([
      db.notes.get(noteId),
      db.folders.toArray(),
      hydrated(),
    ]);
    const crumbs = note?.parentFolderId ? getFolderCrumbs(note.parentFolderId, everyFolder) : [];
    const allFolders = everyFolder.filter((f) => f.archivedAt === null);
    return { note, allFolders, crumbs, isHydrated };
  }, [noteId]);
  const status = statusOf(data ? data.note !== undefined : undefined, data?.isHydrated, settled);
  const note = data?.note;
  return loaded(
    status,
    note && data ? { note, allFolders: data.allFolders, crumbs: data.crumbs } : null
  );
}

export function useArchiveView(): Loaded<{ folders: Folder[]; notes: LocalNote[] }> {
  const settled = useFirstPullSettled();
  const data = useLiveQuery(async () => {
    const [archived, isHydrated] = await Promise.all([localArchived(localDb()), hydrated()]);
    return { ...archived, isHydrated };
  }, []);
  const status = statusOf(data ? true : undefined, data?.isHydrated, settled);
  return loaded(status, data);
}

const DEFAULT_SORT: SortOption = "modified-desc";

/** The grid's sort, kept on the device (it used to be `?sort=` in the URL). */
export function useSort(): [SortOption, (sort: SortOption) => void] {
  const sort = useLiveQuery(() => localDb().getMeta("sort"), []) ?? DEFAULT_SORT;
  return [sort, (next) => void localDb().setMeta("sort", next)];
}
