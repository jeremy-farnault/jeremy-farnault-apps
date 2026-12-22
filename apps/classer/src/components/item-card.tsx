"use client";

import { CardActionButton, CardActions, ConfirmDialog } from "@jf/ui";
import { ArrowDownIcon, ArrowUpIcon, TrashIcon } from "@phosphor-icons/react";
import Image from "next/image";
import { useState } from "react";

export type ItemCardData = {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  imageKey: string | null;
  rank: number;
};

type Props = {
  item: ItemCardData;
  totalCount: number;
  onUp: () => void;
  onDown: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

export function ItemCard({ item, totalCount, onUp, onDown, onEdit, onDelete }: Props) {
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <>
      <li
        className="group relative card-raised flex h-[96px] cursor-pointer overflow-hidden rounded-card bg-(--lift-100) surface-blur"
        onClick={onEdit}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") onEdit();
        }}
      >
        {/* Left: thumbnail */}
        <div className="w-[120px] shrink-0 overflow-hidden md:w-40">
          {item.imageUrl ? (
            <div className="relative h-full w-full">
              <Image
                src={item.imageUrl}
                alt={item.name}
                fill
                className="object-cover"
                sizes="160px"
              />
            </div>
          ) : (
            <div className="h-full w-full bg-(--green-400)" />
          )}
        </div>

        {/* Center: rank + name + description */}
        <div className="flex min-w-0 flex-1 flex-col justify-center px-4 py-3">
          <span className="mb-0.5 w-fit rounded-control px-1.5 py-0.5 text-xs font-bold text-(--text) bg-(--green-400)">
            #{item.rank}
          </span>
          <p className="truncate text-sm font-semibold text-(--text)">{item.name}</p>
          {item.description && (
            <p className="mt-0.5 line-clamp-2 text-xs text-(--text-muted)">{item.description}</p>
          )}
        </div>

        {/* Right: up / down */}
        <div
          className="flex shrink-0 flex-col items-center justify-between py-3 pl-2 pr-3"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <CardActionButton
            label="Move up"
            className="flex h-6 w-6 items-center justify-center rounded-full text-(--text) transition-colors hover:bg-(--surface-200) disabled:cursor-not-allowed disabled:opacity-30"
            disabled={item.rank === 1}
            icon={<ArrowUpIcon size={14} weight="bold" />}
            onClick={onUp}
          />
          <CardActionButton
            label="Move down"
            className="flex h-6 w-6 items-center justify-center rounded-full text-(--text) transition-colors hover:bg-(--surface-200) disabled:cursor-not-allowed disabled:opacity-30"
            disabled={item.rank === totalCount}
            icon={<ArrowDownIcon size={14} weight="bold" />}
            onClick={onDown}
          />
        </div>

        {/* Delete — bottom-left over image, hover-reveal */}
        <CardActions pinned={deleteOpen} className="absolute bottom-2 left-2">
          <CardActionButton
            label="Delete item"
            icon={<TrashIcon size={13} />}
            onClick={() => setDeleteOpen(true)}
          />
        </CardActions>
      </li>

      <ConfirmDialog
        isOpen={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete item"
        paragraph={`Permanently delete "${item.name}"? This cannot be undone.`}
        onConfirm={async () => onDelete()}
      />
    </>
  );
}
