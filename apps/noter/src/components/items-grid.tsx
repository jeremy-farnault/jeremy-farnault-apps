"use client";

import { type SortOption, splitItems } from "@/lib/grid-utils";
import { localDb } from "@/lib/local/db";
import { useFolderView, useSort } from "@/lib/local/hooks";
import { localAllNotes } from "@/lib/local/queries";
import { localSearchNotes } from "@/lib/local/search";
import { type NoteDto, noteFromDto } from "@/lib/sync-protocol";
import type { Folder, Note } from "@/lib/types";
import { Divider, FloatingActions, Grid, SearchInput, Toolbar, toolbarButtonClass } from "@jf/ui";
import {
  ArchiveIcon,
  CircleNotchIcon,
  FolderPlusIcon,
  NotePencilIcon,
} from "@phosphor-icons/react";
import dynamic from "next/dynamic";
import { useEffect, useOptimistic, useRef, useState } from "react";
import { Breadcrumb } from "./breadcrumb";
import { EmptyState } from "./empty-state";
import { FolderCard } from "./folder-card";
import { NewFolderButton } from "./new-folder-button";
import { NoteCard } from "./note-card";
import { OfflineLock } from "./offline-lock";
import { OptimisticItemsContext, applyItemsAction } from "./optimistic-items";
import { SearchResults } from "./search-results";
import { ShellLink } from "./shell-link";
import { Missing, SkeletonGrid } from "./view-states";

// The editor (TipTap and its extensions) loads apart from the grid, which only needs the
// previews: the grid paints without it, and it's fetched once the page is idle.
const loadNotePanel = () => import("./note-panel");
const NotePanel = dynamic(() => loadNotePanel().then((m) => m.NotePanel), {
  ssr: false,
  loading: () => (
    // Same veil as ActionModal, so the panel opening over it looks like one step.
    <div className="fixed inset-0 z-[9000] flex items-center justify-center bg-[rgba(34,34,38,0.30)] backdrop-blur-[13px]">
      <CircleNotchIcon size={24} className="animate-spin text-white" />
    </div>
  ),
});

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "modified-desc", label: "Last modified" },
  { value: "alpha-asc", label: "Name A–Z" },
  { value: "alpha-desc", label: "Name Z–A" },
  { value: "type", label: "Folders first" },
];

type PanelState = { mode: "new" } | { mode: "existing"; note: Note };

const NO_FOLDERS: Folder[] = [];
const NO_NOTES: Note[] = [];

/** A folder's grid (`null`: the root), read from the device's store. */
export function ItemsGrid({ folderId }: { folderId: string | null }) {
  const view = useFolderView(folderId);
  const [sort, setSort] = useSort();
  const ready = view.status === "ready" ? view : null;
  const allFolders = ready?.allFolders ?? NO_FOLDERS;
  const currentFolderId = folderId;

  const [panel, setPanel] = useState<PanelState | null>(null);

  // Fetch the editor once the grid has painted, so opening a note doesn't wait for it.
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 1500));
    idle(() => void loadNotePanel());
  }, []);
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Note[] | null>(null);
  // The server didn't answer: the results are the device's own.
  const [searchDegraded, setSearchDegraded] = useState(false);
  const searchRun = useRef(0);
  const [items, applyOptimistic] = useOptimistic(
    { folders: ready?.folders ?? NO_FOLDERS, notes: ready?.notes ?? NO_NOTES },
    applyItemsAction
  );
  const { pinnedItems, normalItems } = splitItems(
    items.folders,
    items.notes,
    sort,
    ready?.folderEffectiveDates
  );
  const hasPinned = pinnedItems.length > 0;
  const isEmpty = pinnedItems.length === 0 && normalItems.length === 0;

  // The device's results show at once; the server's (ranked by Postgres) replace them when they
  // arrive. No answer within 2.5 s, or offline: the device's stay, and say so. Never decided on
  // `navigator.onLine`: the request is always tried.
  async function handleDebouncedSearch(query: string) {
    const run = ++searchRun.current;
    if (!query.trim()) {
      setIsSearching(false);
      setSearchQuery("");
      setSearchResults(null);
      setSearchDegraded(false);
      return;
    }
    setIsSearching(true);
    setSearchQuery(query);
    const local = localSearchNotes(await localAllNotes(localDb()), query);
    if (run !== searchRun.current) return;
    setSearchResults(local);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(2500),
      });
      if (!res.ok) throw new Error(`search ${res.status}`);
      const server = ((await res.json()) as NoteDto[]).map(noteFromDto);
      if (run !== searchRun.current) return;
      setSearchResults(server);
      setSearchDegraded(false);
    } catch {
      if (run === searchRun.current) setSearchDegraded(true);
    }
  }

  if (view.status === "missing") return <Missing what="folder" />;
  if (!ready) return <SkeletonGrid />;

  return (
    <OptimisticItemsContext value={applyOptimistic}>
      <div className="w-full px-4 pt-6 pb-floating">
        <Breadcrumb crumbs={ready.crumbs} />

        <Toolbar
          search={
            <SearchInput placeholder="Search notes…" onDebouncedChange={handleDebouncedSearch} />
          }
          sort={{
            value: sort,
            onValueChange: (value) => setSort(value as SortOption),
            options: SORT_OPTIONS,
          }}
          actions={
            <ShellLink
              href="/archive"
              title="Archive"
              aria-label="Archive"
              className={toolbarButtonClass()}
            >
              <ArchiveIcon size={20} />
            </ShellLink>
          }
        />

        {isSearching ? (
          <SearchResults
            notes={searchResults ?? []}
            allFolders={allFolders}
            onNoteClick={(note) => setPanel({ mode: "existing", note })}
            onFolderLinkClick={() => {
              setIsSearching(false);
              setSearchResults(null);
            }}
            degraded={searchDegraded}
            query={searchQuery}
          />
        ) : isEmpty ? (
          <EmptyState />
        ) : (
          <div className="flex flex-col gap-6">
            {hasPinned && (
              <>
                <Grid>
                  {pinnedItems.map((item) =>
                    item.kind === "folder" ? (
                      <FolderCard key={item.data.id} folder={item.data} allFolders={allFolders} />
                    ) : (
                      <NoteCard
                        key={item.data.id}
                        note={item.data}
                        allFolders={allFolders}
                        onNoteClick={(note) => setPanel({ mode: "existing", note })}
                      />
                    )
                  )}
                </Grid>
                <Divider />
              </>
            )}
            <Grid startCols={2}>
              {normalItems.map((item) =>
                item.kind === "folder" ? (
                  <FolderCard key={item.data.id} folder={item.data} allFolders={allFolders} />
                ) : (
                  <NoteCard
                    key={item.data.id}
                    note={item.data}
                    allFolders={allFolders}
                    onNoteClick={(note) => setPanel({ mode: "existing", note })}
                  />
                )
              )}
            </Grid>
          </div>
        )}

        {/* Floating CTAs */}
        <OfflineLock>
          <FloatingActions
            secondary={{
              icon: <FolderPlusIcon size={22} />,
              label: "New folder",
              onClick: () => setFolderModalOpen(true),
            }}
            primary={{
              icon: <NotePencilIcon size={22} />,
              label: "New note",
              onClick: () => setPanel({ mode: "new" }),
            }}
          />
        </OfflineLock>

        {panel && (
          <NotePanel
            note={panel.mode === "existing" ? panel.note : null}
            parentFolderId={currentFolderId}
            onClose={() => setPanel(null)}
          />
        )}

        <NewFolderButton
          parentFolderId={currentFolderId}
          isOpen={folderModalOpen}
          onClose={() => setFolderModalOpen(false)}
        />
      </div>
    </OptimisticItemsContext>
  );
}
