"use client";

import { Switch } from "@jf/ui";
import { CaretDownIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { BottomSheet } from "./bottom-sheet";

/**
 * The pool and 'Living only' filter as one small chip ("Mixed · Everyone"), so they don't
 * take up the screen. Tapping it opens a sheet to change either; changes apply at once.
 */
export function PoolChip({
  pools,
  current,
  livingOnly,
  onChoose,
  onLivingOnly,
}: {
  pools: { slug: string; name: string }[];
  current: string;
  livingOnly: boolean;
  onChoose: (slug: string) => void;
  onLivingOnly: (next: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const name = pools.find((p) => p.slug === current)?.name ?? current;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="flex items-center gap-1.5 rounded-full voter-card px-4 py-1.5 text-sm font-medium"
      >
        <span>{name}</span>
        <span className="text-(--text-subtle)">·</span>
        <span className="text-(--text-muted)">{livingOnly ? "Living" : "Everyone"}</span>
        <CaretDownIcon size={14} className="text-(--text-muted)" />
      </button>
      <BottomSheet open={open} onClose={() => setOpen(false)} title="What to vote on">
        <div aria-label="Pool" className="flex flex-col gap-2">
          {pools.map((pool) => {
            const selected = pool.slug === current;
            return (
              <button
                key={pool.slug}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  onChoose(pool.slug);
                  setOpen(false);
                }}
                className={`rounded-control px-4 py-3 text-left font-medium transition-colors ${
                  selected
                    ? "bg-(--primary) text-(--primary-foreground)"
                    : "voter-well hover:text-(--text)"
                }`}
              >
                {pool.name}
              </button>
            );
          })}
        </div>
        <Switch label="Living people only" checked={livingOnly} onCheckedChange={onLivingOnly} />
      </BottomSheet>
    </>
  );
}
