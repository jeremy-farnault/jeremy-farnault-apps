"use client";

import { FeedFilterBar } from "@/components/feed-filters";
import { FeedItem } from "@/components/feed-item";
import { fetchFeedPageAction } from "@/lib/actions";
import type { FeedCursor, FeedFilters, FeedItem as FeedItemData, FeedTag } from "@/lib/queries";
import { unwrap } from "@jf/auth/action";
import { FloatingCTA } from "@jf/ui";
import { CircleNotchIcon, ImagesIcon } from "@phosphor-icons/react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

type Props = {
  handle: string;
  isOwner: boolean;
  initialItems: FeedItemData[];
  initialCursor: FeedCursor | null;
  availableTags: FeedTag[];
};

function formatDay(date: string): string {
  // The `date` column is a "YYYY-MM-DD" string; the Z guard avoids the day drifting in
  // negative-offset timezones.
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** Group the concatenated item list by day, preserving newest-first order. */
function groupByDay(items: FeedItemData[]): { date: string; items: FeedItemData[] }[] {
  const groups = new Map<string, FeedItemData[]>();
  for (const item of items) {
    const existing = groups.get(item.date);
    if (existing) existing.push(item);
    else groups.set(item.date, [item]);
  }
  return [...groups.entries()].map(([date, groupItems]) => ({ date, items: groupItems }));
}

const NO_FILTERS: FeedFilters = { tags: [], from: null, to: null };

function isActive(f: FeedFilters): boolean {
  return f.tags.length > 0 || f.from !== null || f.to !== null;
}

// The item form holds the rich-text editor (TipTap and ProseMirror), the heaviest code in
// the app. Only the owner can open it, so it loads as its own chunk the first time the
// owner's feed renders, and visitors never download it.
const ItemFormModal = dynamic(
  () => import("@/components/item-form-modal").then((m) => m.ItemFormModal),
  { ssr: false }
);

export function PortfolioFeed({
  handle,
  isOwner,
  initialItems,
  initialCursor,
  availableTags,
}: Props) {
  const router = useRouter();
  const [items, setItems] = useState<FeedItemData[]>(initialItems);
  const [cursor, setCursor] = useState<FeedCursor | null>(initialCursor);
  const [filters, setFilters] = useState<FeedFilters>(NO_FILTERS);
  const [loading, setLoading] = useState(false);
  // Fetching the next page at the bottom (not a filter change, which replaces the list).
  const [loadingMore, setLoadingMore] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const filtersRef = useRef(filters);

  // Load page 1 for the given filters, replacing the current list. No round-trip when
  // there are no active filters — the unfiltered page 1 is exactly `initialItems`.
  const loadFirst = useCallback(
    (f: FeedFilters) => {
      if (!isActive(f)) {
        setItems(initialItems);
        setCursor(initialCursor);
        return;
      }
      setLoading(true);
      unwrap(fetchFeedPageAction(handle, null, f))
        .then(({ items: next, nextCursor }) => {
          setItems(next);
          setCursor(nextCursor);
        })
        .finally(() => setLoading(false));
    },
    [handle, initialItems, initialCursor]
  );

  function applyFilters(next: FeedFilters) {
    filtersRef.current = next;
    setFilters(next);
    loadFirst(next);
  }

  // Re-seed after a mutation (router.refresh); respect any active filters.
  useEffect(() => {
    loadFirst(filtersRef.current);
  }, [loadFirst]);

  const loadMore = useCallback(() => {
    if (!cursor || loading) return;
    setLoading(true);
    setLoadingMore(true);
    unwrap(fetchFeedPageAction(handle, cursor, filtersRef.current))
      .then(({ items: next, nextCursor }) => {
        setItems((prev) => [...prev, ...next]);
        setCursor(nextCursor);
      })
      .finally(() => {
        setLoading(false);
        setLoadingMore(false);
      });
  }, [cursor, loading, handle]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !cursor) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) loadMore();
      },
      { rootMargin: "200px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [cursor, loadMore]);

  function openCreate() {
    setEditingId(null);
    setModalOpen(true);
  }

  function openEdit(id: string) {
    setEditingId(id);
    setModalOpen(true);
  }

  function handleSaved() {
    setModalOpen(false);
    router.refresh();
  }

  const filtering = isActive(filters);
  const groups = groupByDay(items);

  return (
    <>
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 pt-8 pb-floating">
        <FeedFilterBar tags={availableTags} value={filters} onChange={applyFilters} />

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 py-12 text-center">
            <p className="text-base font-medium text-(--text)">
              {filtering
                ? "No posts match your filters."
                : isOwner
                  ? "You haven't shared anything yet."
                  : "Nothing shared yet."}
            </p>
            {!filtering && isOwner && (
              <p className="max-w-sm text-sm text-(--text-secondary)">
                Create your first post to start your portfolio.
              </p>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-8">
            {groups.map((group) => (
              <section key={group.date} className="flex flex-col gap-4">
                <time className="text-xs font-medium uppercase tracking-wide text-(--text-muted)">
                  {formatDay(group.date)}
                </time>
                <div className="flex flex-col gap-8">
                  {group.items.map((item) => (
                    <FeedItem
                      key={item.id}
                      item={item}
                      {...(isOwner ? { onEdit: () => openEdit(item.id) } : {})}
                    />
                  ))}
                </div>
              </section>
            ))}
            {/* The sentinel keeps its height whether or not the spinner shows, so posts arriving
                never make the page jump. Gone at the real end of the feed. */}
            {cursor && (
              <div ref={sentinelRef} className="flex h-10 w-full items-center justify-center">
                <output aria-live="polite">
                  {loadingMore && (
                    <>
                      <CircleNotchIcon size={22} className="animate-spin text-(--text-subtle)" />
                      <span className="sr-only">Loading more posts</span>
                    </>
                  )}
                </output>
              </div>
            )}
          </div>
        )}
      </main>

      {isOwner && (
        <>
          <FloatingCTA label="Add photos" icon={<ImagesIcon size={22} />} onClick={openCreate} />
          <ItemFormModal
            isOpen={modalOpen}
            itemId={editingId}
            onClose={() => setModalOpen(false)}
            onSaved={handleSaved}
          />
        </>
      )}
    </>
  );
}
