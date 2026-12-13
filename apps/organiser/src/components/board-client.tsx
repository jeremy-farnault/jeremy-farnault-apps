"use client";

import {
  createCardAction,
  createColumnAction,
  createTagAction,
  deleteCardAction,
  deleteColumnAction,
  deleteTagAction,
  moveCardAction,
  moveColumnAction,
  setColumnCollapsedAction,
  updateCardAction,
  updateColumnAction,
  updateTagAction,
} from "@/lib/actions";
import type { CardRow, ColumnRow, TagRow } from "@/lib/queries";
import {
  type Collision,
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  type UniqueIdentifier,
  closestCorners,
  pointerWithin,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { unwrap } from "@jf/auth/action";
import { TextInput, cn } from "@jf/ui";
import { keyBetween } from "@jf/ui/ordering";
import { extractPlainText } from "@jf/ui/rich-text";
import { PlusIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { BoardColumn } from "./board-column";
import { BoardToolbar, type DeadlineBucket } from "./board-toolbar";
import { CardDetailModal } from "./card-detail-modal";
import { CardTile } from "./card-tile";
import type { DeleteColumnMode } from "./column-delete-dialog";
import { ManageTagsModal } from "./manage-tags-modal";

// Signed whole-day count from today to a date-only deadline (local day).
function daysUntilDeadline(deadline: string): number {
  const [y, m, d] = deadline.split("-").map(Number);
  const due = new Date(y as number, (m as number) - 1, d as number);
  due.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((due.getTime() - today.getTime()) / 86_400_000);
}

function byPosition<T extends { position: string }>(a: T, b: T): number {
  return a.position < b.position ? -1 : a.position > b.position ? 1 : 0;
}

export function BoardClient({
  boardId,
  columns: initialColumns,
  cards: initialCards,
  tags: initialTags,
  cardTagIds: initialCardTagIds,
}: {
  boardId: string;
  columns: ColumnRow[];
  cards: CardRow[];
  tags: TagRow[];
  cardTagIds: Record<string, string[]>;
}) {
  const [columns, setColumns] = useState<ColumnRow[]>(initialColumns);
  const [cards, setCards] = useState<CardRow[]>(initialCards);
  const [tags, setTags] = useState<TagRow[]>(initialTags);
  const [cardTagIds, setCardTagIds] = useState<Record<string, string[]>>(initialCardTagIds);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeType, setActiveType] = useState<"card" | "column" | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [managingTags, setManagingTags] = useState(false);

  // ─── Transient search & filter view (not persisted) ───────────────
  const [search, setSearch] = useState("");
  const [filterTagIds, setFilterTagIds] = useState<string[]>([]);
  const [deadlineBucket, setDeadlineBucket] = useState<DeadlineBucket | null>(null);
  const [filterColor, setFilterColor] = useState<string | null>(null);
  const [searchKey, setSearchKey] = useState(0);

  const hasActiveFilters =
    search.trim() !== "" ||
    filterTagIds.length > 0 ||
    deadlineBucket !== null ||
    filterColor !== null;

  function clearFilters() {
    setSearch("");
    setFilterTagIds([]);
    setDeadlineBucket(null);
    setFilterColor(null);
    setSearchKey((k) => k + 1);
  }

  // ─── Edge fades for the horizontally-scrolling column row ──────────
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollFades = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 1);
    setCanScrollRight(Math.ceil(el.scrollLeft + el.clientWidth) < el.scrollWidth - 1);
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: columns/cards are triggers — a change to the set alters the scrollable width, so re-measure.
  useEffect(() => {
    updateScrollFades();
    window.addEventListener("resize", updateScrollFades);
    return () => window.removeEventListener("resize", updateScrollFades);
  }, [updateScrollFades, columns, cards]);

  const tagsById = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);

  function tagsForCard(cardId: string): TagRow[] {
    return (cardTagIds[cardId] ?? [])
      .map((id) => tagsById.get(id))
      .filter((t): t is TagRow => Boolean(t));
  }

  function matchesFilters(card: CardRow): boolean {
    const query = search.trim().toLowerCase();
    if (query) {
      const haystack = `${card.title}\n${extractPlainText(card.body, 10_000)}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    if (filterTagIds.length > 0) {
      const ids = cardTagIds[card.id] ?? [];
      if (!filterTagIds.some((id) => ids.includes(id))) return false;
    }

    if (deadlineBucket) {
      const days = card.deadline ? daysUntilDeadline(card.deadline) : null;
      if (deadlineBucket === "none" && card.deadline !== null) return false;
      if (deadlineBucket === "has-date" && card.deadline === null) return false;
      if (deadlineBucket === "overdue" && !(days !== null && days < 0)) return false;
      if (deadlineBucket === "due-soon" && !(days !== null && days >= 0 && days <= 7)) return false;
    }

    if (filterColor && card.color !== filterColor) return false;

    return true;
  }

  const tagUsage = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const ids of Object.values(cardTagIds)) {
      for (const id of ids) counts[id] = (counts[id] ?? 0) + 1;
    }
    return counts;
  }, [cardTagIds]);

  const cardsRef = useRef(cards);
  cardsRef.current = cards;
  const columnsRef = useRef(columns);
  columnsRef.current = columns;
  const cardsSnapshotRef = useRef<CardRow[]>(cards);
  const columnsSnapshotRef = useRef<ColumnRow[]>(columns);

  // Last target the pointer genuinely resolved to, and the drag delta at which the last
  // cross-column preview was applied. Both exist to break the feedback loop described on
  // collisionDetectionStrategy and handleDragOver below.
  const lastOverIdRef = useRef<UniqueIdentifier | null>(null);
  const lastPreviewDeltaRef = useRef<{ x: number; y: number } | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  // Prefer a card under the pointer, then fall back to the column under the pointer — the
  // latter is what makes an empty column droppable (closestCorners otherwise lets a card in
  // a neighbouring column win over the empty column's far corners). closestCorners remains
  // the last resort for the keyboard sensor / off-screen autoscroll, which have no pointer.
  const collisionDetectionStrategy = useCallback<CollisionDetection>((args) => {
    const ids = new Set(columnsRef.current.map((c) => c.id));
    const remember = (collisions: Collision[]): Collision[] => {
      const first = collisions[0];
      if (first) lastOverIdRef.current = first.id;
      return collisions;
    };

    // No pointer (keyboard sensor, off-screen autoscroll): geometry is the only signal.
    if (!args.pointerCoordinates) return remember(closestCorners(args));

    const hits = pointerWithin(args);
    const cardHit = hits.find(({ id }) => !ids.has(String(id)));
    if (cardHit) return remember([cardHit]);

    const columnHit = hits.find(({ id }) => ids.has(String(id)));
    if (columnHit) {
      // Over a gap or the empty tail of the card's *own* column: resolve to the nearest card
      // instead. Same-column reordering is driven by the card under the pointer, so keeping
      // the column here would freeze the sortable preview and make a release in the gap a
      // no-op. Every other column keeps the column hit, which is what lets an empty one
      // accept a card.
      const activeCard = cardsRef.current.find((c) => c.id === String(args.active.id));
      if (activeCard && activeCard.columnId === String(columnHit.id)) {
        const nearestCard = closestCorners(args).find(({ id }) => !ids.has(String(id)));
        return remember(nearestCard ? [nearestCard] : [columnHit]);
      }
      return remember([columnHit]);
    }

    // Dead space: the 16px gutters between columns, the board's padding, the "add column"
    // tile. Nothing is under the pointer, and resolving by corner distance oscillates —
    // previewing a move into the nearest column re-flows both columns, which makes a card
    // in the *old* column the nearest corner, which previews the move back, and so on until
    // React gives up with "maximum update depth exceeded". Hold the last real target so the
    // board stays still until the pointer reaches a column again; that also makes the drop
    // land where the preview says it will.
    const last = lastOverIdRef.current;
    return last === null ? remember(closestCorners(args)) : [{ id: last }];
  }, []);

  const orderedColumns = [...columns].sort(byPosition);
  const columnIds = new Set(columns.map((c) => c.id));

  function cardsForColumn(list: CardRow[], columnId: string): CardRow[] {
    return list.filter((c) => c.columnId === columnId).sort(byPosition);
  }

  // What the column actually renders — drop maths has to run against this list, not the
  // full one, or an active filter shifts every index the user is aiming at.
  function visibleCardsForColumn(list: CardRow[], columnId: string): CardRow[] {
    return cardsForColumn(list, columnId).filter(matchesFilters);
  }

  function resolveColumnId(overId: string, list: CardRow[]): string | undefined {
    if (columnIds.has(overId)) return overId;
    return list.find((c) => c.id === overId)?.columnId;
  }

  // ─── Card mutations ───────────────────────────────────────────────
  async function handleAddCard(columnId: string, title: string) {
    try {
      const created = await unwrap(createCardAction({ columnId, title }));
      setCards((prev) => [...prev, created]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    }
  }

  async function handleUpdateCard(
    cardId: string,
    input: {
      title: string;
      body: string | null;
      color: string | null;
      important: boolean;
      deadline: string | null;
      columnId: string;
      tagIds: string[];
    }
  ) {
    const updated = await unwrap(updateCardAction({ cardId, ...input }));
    setCards((prev) => prev.map((c) => (c.id === cardId ? updated : c)));
    setCardTagIds((prev) => ({ ...prev, [cardId]: input.tagIds }));
  }

  async function handleDeleteCard(cardId: string) {
    await unwrap(deleteCardAction({ cardId }));
    setCards((prev) => prev.filter((c) => c.id !== cardId));
    setCardTagIds((prev) => {
      const { [cardId]: _removed, ...rest } = prev;
      return rest;
    });
  }

  // ─── Tag mutations ────────────────────────────────────────────────
  async function handleCreateTag(name: string): Promise<TagRow> {
    const tag = await unwrap(createTagAction({ name }));
    setTags((prev) => (prev.some((t) => t.id === tag.id) ? prev : [...prev, tag]));
    return tag;
  }

  async function handleUpdateTag(tagId: string, input: { name: string; color: string }) {
    const updated = await unwrap(updateTagAction({ tagId, ...input }));
    setTags((prev) => prev.map((t) => (t.id === tagId ? updated : t)));
  }

  async function handleDeleteTag(tagId: string) {
    await unwrap(deleteTagAction({ tagId }));
    setTags((prev) => prev.filter((t) => t.id !== tagId));
    setCardTagIds((prev) => {
      const next: Record<string, string[]> = {};
      for (const [cardId, ids] of Object.entries(prev)) {
        next[cardId] = ids.filter((id) => id !== tagId);
      }
      return next;
    });
  }

  // ─── Column mutations ─────────────────────────────────────────────
  const [addingColumn, setAddingColumn] = useState(false);
  const [columnName, setColumnName] = useState("");

  async function handleCreateColumn() {
    const name = columnName.trim();
    if (!name) {
      setAddingColumn(false);
      return;
    }
    try {
      const created = await unwrap(createColumnAction({ boardId, name }));
      setColumns((prev) => [...prev, created]);
      setColumnName("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    }
  }

  async function handleUpdateColumn(
    columnId: string,
    input: { name: string; color: string | null; isDone: boolean }
  ) {
    await unwrap(
      updateColumnAction({
        columnId,
        name: input.name,
        color: input.color,
        isDone: input.isDone,
      })
    );
    setColumns((prev) => prev.map((c) => (c.id === columnId ? { ...c, ...input } : c)));
  }

  function handleToggleCollapsed(columnId: string, collapsed: boolean) {
    setColumns((prev) => prev.map((c) => (c.id === columnId ? { ...c, collapsed } : c)));
    void unwrap(setColumnCollapsedAction({ columnId, collapsed })).catch((err) => {
      setColumns((prev) =>
        prev.map((c) => (c.id === columnId ? { ...c, collapsed: !collapsed } : c))
      );
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    });
  }

  async function handleDeleteColumn(columnId: string, mode: DeleteColumnMode) {
    const { movedCards } = await unwrap(
      deleteColumnAction(
        mode.mode === "move-cards"
          ? { columnId, mode: "move-cards", targetColumnId: mode.targetColumnId }
          : { columnId, mode: "delete-cards" }
      )
    );
    setColumns((prev) => prev.filter((c) => c.id !== columnId));
    setCards((prev) => {
      const withoutColumn = prev.filter((c) => c.columnId !== columnId);
      if (movedCards.length === 0) return withoutColumn;
      const movedIds = new Set(movedCards.map((m) => m.id));
      return [...withoutColumn.filter((c) => !movedIds.has(c.id)), ...movedCards];
    });
  }

  // ─── Drag and drop ────────────────────────────────────────────────
  function handleDragStart(event: DragStartEvent) {
    cardsSnapshotRef.current = cardsRef.current;
    columnsSnapshotRef.current = columnsRef.current;
    lastOverIdRef.current = null;
    lastPreviewDeltaRef.current = null;
    setActiveId(String(event.active.id));
    setActiveType((event.active.data.current?.type as "card" | "column") ?? null);
  }

  // Where a card ends up for a given `over` target: its column, and a position key derived
  // from the neighbours it lands between. Returns the card unchanged when the drop is a
  // no-op, so callers can skip both the state write and the server round-trip.
  function resolveDrop(list: CardRow[], activeId: string, overId: string | null): CardRow | null {
    const activeCard = list.find((c) => c.id === activeId);
    if (!activeCard) return null;
    if (!overId || overId === activeId) return activeCard;

    const targetColumnId = resolveColumnId(overId, list);
    if (!targetColumnId) return activeCard;

    const siblings = visibleCardsForColumn(list, targetColumnId);

    // Over the column itself (its padding or empty space): append when arriving from
    // another column, and leave the card alone when it already lives here.
    if (columnIds.has(overId)) {
      if (activeCard.columnId === targetColumnId) return activeCard;
      const last = siblings[siblings.length - 1] ?? null;
      return {
        ...activeCard,
        columnId: targetColumnId,
        position: keyBetween(last?.position ?? null, null),
      };
    }

    // Same-column reorder: move within the rendered ordering via arrayMove so the result is
    // direction-correct (inserting "before the hovered card" alone lands downward drags one
    // slot too high). Mirrors the column-reorder math in handleDragEnd.
    if (activeCard.columnId === targetColumnId) {
      const oldIndex = siblings.findIndex((c) => c.id === activeId);
      const newIndex = siblings.findIndex((c) => c.id === overId);
      if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return activeCard;

      const reordered = arrayMove(siblings, oldIndex, newIndex);
      const before = reordered[newIndex - 1] ?? null;
      const after = reordered[newIndex + 1] ?? null;
      return {
        ...activeCard,
        position: keyBetween(before?.position ?? null, after?.position ?? null),
      };
    }

    // Cross-column move: take the hovered card's slot.
    const targetCards = siblings.filter((c) => c.id !== activeId);
    const insertAt = targetCards.findIndex((c) => c.id === overId);
    if (insertAt === -1) return activeCard;

    const before = targetCards[insertAt - 1] ?? null;
    const after = targetCards[insertAt] ?? null;
    return {
      ...activeCard,
      columnId: targetColumnId,
      position: keyBetween(before?.position ?? null, after?.position ?? null),
    };
  }

  function handleDragOver(event: DragOverEvent) {
    if (event.active.data.current?.type !== "card") return;
    const active = String(event.active.id);
    const over = event.over ? String(event.over.id) : null;
    if (!over || over === active) return;

    const list = cardsRef.current;
    const activeCard = list.find((c) => c.id === active);
    if (!activeCard) return;

    const targetColumnId = resolveColumnId(over, list);
    if (!targetColumnId) return;

    // Only the column change is previewed mid-drag. Rewriting positions within a column
    // here would fight dnd-kit: the board re-flows under a stationary pointer, that picks
    // a new collision target, the [overId] effect calls back in, and the cascade only ends
    // when React bails out with "Maximum update depth exceeded". SortableContext already
    // previews same-column reordering with transforms, and handleDragEnd commits it.
    if (targetColumnId === activeCard.columnId) return;

    // Same cascade, one level up: a cross-column preview re-flows the board, and the new
    // geometry can hand dnd-kit a target in the column the card just left — under a pointer
    // that never moved. One preview per pointer position is enough to stop that dead; a real
    // column change always comes with a delta the user produced (or that autoscroll did).
    const previousDelta = lastPreviewDeltaRef.current;
    if (previousDelta && previousDelta.x === event.delta.x && previousDelta.y === event.delta.y) {
      return;
    }

    const moved = resolveDrop(list, active, over);
    if (!moved || moved === activeCard) return;

    lastPreviewDeltaRef.current = { x: event.delta.x, y: event.delta.y };
    const next = list.map((c) => (c.id === active ? moved : c));
    cardsRef.current = next;
    setCards(next);
  }

  async function handleDragEnd(event: DragEndEvent) {
    const type = event.active.data.current?.type;
    setActiveId(null);
    setActiveType(null);

    if (type === "column") {
      const activeColId = String(event.active.id);
      const overId = event.over ? String(event.over.id) : null;
      if (!overId) return;
      const overColId = columnsRef.current.some((c) => c.id === overId)
        ? overId
        : cardsRef.current.find((c) => c.id === overId)?.columnId;
      if (!overColId || overColId === activeColId) return;

      const ordered = [...columnsRef.current].sort(byPosition);
      const oldIndex = ordered.findIndex((c) => c.id === activeColId);
      const newIndex = ordered.findIndex((c) => c.id === overColId);
      if (oldIndex === -1 || newIndex === -1) return;

      const reordered = arrayMove(ordered, oldIndex, newIndex);
      const idx = reordered.findIndex((c) => c.id === activeColId);
      const before = reordered[idx - 1] ?? null;
      const after = reordered[idx + 1] ?? null;
      const position = keyBetween(before?.position ?? null, after?.position ?? null);

      setColumns((prev) => prev.map((c) => (c.id === activeColId ? { ...c, position } : c)));
      try {
        await unwrap(moveColumnAction({ columnId: activeColId, position }));
      } catch (err) {
        setColumns(columnsSnapshotRef.current);
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
      return;
    }

    // Card move — any column change was applied optimistically in onDragOver; the final
    // slot within that column is settled here, once the board has stopped moving.
    const active = String(event.active.id);
    const overId = event.over ? String(event.over.id) : null;
    const moved = resolveDrop(cardsRef.current, active, overId);
    if (!moved) return;
    setCards((prev) => prev.map((c) => (c.id === active ? moved : c)));

    const original = cardsSnapshotRef.current.find((c) => c.id === active);
    if (original?.columnId === moved.columnId && original.position === moved.position) return;

    try {
      await unwrap(
        moveCardAction({
          cardId: moved.id,
          toColumnId: moved.columnId,
          position: moved.position,
        })
      );
    } catch (err) {
      setCards(cardsSnapshotRef.current);
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    }
  }

  const activeCard =
    activeType === "card" && activeId ? (cards.find((c) => c.id === activeId) ?? null) : null;
  const activeColumn =
    activeType === "column" && activeId ? (columns.find((c) => c.id === activeId) ?? null) : null;
  const selectedCard = selectedCardId ? (cards.find((c) => c.id === selectedCardId) ?? null) : null;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetectionStrategy}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
    >
      <div className="flex min-h-0 w-full flex-1 flex-col">
        <BoardToolbar
          searchKey={searchKey}
          onSearchChange={setSearch}
          allTags={tags}
          filterTagIds={filterTagIds}
          onToggleTag={(tagId) =>
            setFilterTagIds((prev) =>
              prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
            )
          }
          deadlineBucket={deadlineBucket}
          onDeadlineChange={setDeadlineBucket}
          filterColor={filterColor}
          onColorChange={setFilterColor}
          hasActiveFilters={hasActiveFilters}
          onClear={clearFilters}
          onManageTags={() => setManagingTags(true)}
        />

        <div className="relative flex min-h-0 w-full flex-1">
          <div
            ref={scrollRef}
            onScroll={updateScrollFades}
            className="flex h-full w-full snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 pt-3 sm:snap-none"
          >
            <SortableContext
              items={orderedColumns.map((c) => c.id)}
              strategy={horizontalListSortingStrategy}
            >
              {orderedColumns.map((column) => (
                <BoardColumn
                  key={column.id}
                  column={column}
                  cards={visibleCardsForColumn(cards, column.id)}
                  isDoneColumn={column.isDone}
                  isOnlyColumn={columns.length <= 1}
                  otherColumns={orderedColumns
                    .filter((c) => c.id !== column.id)
                    .map((c) => ({ id: c.id, name: c.name }))}
                  tagsForCard={tagsForCard}
                  onAddCard={handleAddCard}
                  onCardClick={(card) => setSelectedCardId(card.id)}
                  onUpdate={handleUpdateColumn}
                  onToggleCollapsed={handleToggleCollapsed}
                  onDelete={handleDeleteColumn}
                />
              ))}
            </SortableContext>

            <div className="min-w-[85vw] max-w-[85vw] snap-start px-2 pb-2 sm:min-w-[280px] sm:max-w-[280px] sm:snap-align-none">
              {addingColumn ? (
                <TextInput
                  value={columnName}
                  onChange={setColumnName}
                  placeholder="Column name"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleCreateColumn();
                    } else if (e.key === "Escape") {
                      setColumnName("");
                      setAddingColumn(false);
                    }
                  }}
                  onBlur={() => {
                    if (!columnName.trim()) setAddingColumn(false);
                  }}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setAddingColumn(true)}
                  className={cn(
                    "flex w-full items-center gap-1 rounded-[16px] px-3 py-3 text-sm text-(--text-muted)",
                    "bg-(--surface-100) hover:bg-(--surface-150) hover:text-(--text)"
                  )}
                >
                  <PlusIcon size={16} /> Add column
                </button>
              )}
            </div>
          </div>

          {/* Edge blur: columns dissolve into a light blur as they scroll off, like
              the aerospace landing calendar. Strongest at the edge, tapering inward. */}
          <div
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-y-0 left-0 hidden w-16 backdrop-blur-[3px] transition-opacity duration-300 sm:block",
              "[mask-image:linear-gradient(to_right,black,transparent)] [-webkit-mask-image:linear-gradient(to_right,black,transparent)]",
              canScrollLeft ? "opacity-100" : "opacity-0"
            )}
          />
          <div
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-y-0 right-0 hidden w-16 backdrop-blur-[3px] transition-opacity duration-300 sm:block",
              "[mask-image:linear-gradient(to_left,black,transparent)] [-webkit-mask-image:linear-gradient(to_left,black,transparent)]",
              canScrollRight ? "opacity-100" : "opacity-0"
            )}
          />
        </div>
      </div>

      <DragOverlay>
        {activeCard ? (
          <CardTile
            card={activeCard}
            tags={tagsForCard(activeCard.id)}
            isDoneColumn={columns.find((c) => c.id === activeCard.columnId)?.isDone ?? false}
          />
        ) : activeColumn ? (
          <div className="min-w-[85vw] max-w-[85vw] rounded-[16px] bg-(--surface-150) px-3 py-3 text-sm font-semibold text-(--text) shadow-lg sm:min-w-[280px] sm:max-w-[280px]">
            {activeColumn.name}
          </div>
        ) : null}
      </DragOverlay>

      {selectedCard && (
        <CardDetailModal
          key={selectedCard.id}
          card={selectedCard}
          columns={orderedColumns.map((c) => ({ id: c.id, name: c.name }))}
          allTags={tags}
          initialTagIds={cardTagIds[selectedCard.id] ?? []}
          onClose={() => setSelectedCardId(null)}
          onSave={(input) => handleUpdateCard(selectedCard.id, input)}
          onCreateTag={handleCreateTag}
          onDelete={() => handleDeleteCard(selectedCard.id)}
        />
      )}

      <ManageTagsModal
        tags={tags}
        usage={tagUsage}
        isOpen={managingTags}
        onClose={() => setManagingTags(false)}
        onCreate={async (name) => {
          await handleCreateTag(name);
        }}
        onUpdate={handleUpdateTag}
        onDelete={handleDeleteTag}
      />
    </DndContext>
  );
}
