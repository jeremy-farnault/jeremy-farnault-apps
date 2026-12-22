"use client";

import type { SetAsideRow } from "@/lib/queries";
import { XIcon } from "@phosphor-icons/react";

type Props = {
  values: SetAsideRow[];
  onDiscard: (id: string) => void;
};

/**
 * Values kept from earlier arcs whose slots this arc doesn't have, one group per arc.
 * They return to a slot on their own when the arc gains one with their label.
 */
export function SetAsideValues({ values, onDiscard }: Props) {
  if (values.length === 0) return null;

  const groups = new Map<string, SetAsideRow[]>();
  for (const value of values) {
    groups.set(value.fromArcName, [...(groups.get(value.fromArcName) ?? []), value]);
  }

  return (
    <>
      {[...groups].map(([arcName, rows]) => (
        <section key={arcName} className="flex flex-col gap-2">
          <h2 className="text-xs font-medium text-(--text-muted)">
            From {arcName || "another arc"}
          </h2>
          <dl className="flex flex-col gap-1.5 rounded-card bg-(--lift-100) px-5 py-4">
            {rows.map((row) => (
              <div key={row.id} className="flex items-start gap-3">
                <dt className="w-32 shrink-0 break-words text-sm text-(--text-muted)">
                  {row.label}
                </dt>
                <dd className="min-w-0 flex-1 break-words text-sm text-(--text-secondary)">
                  {row.value}
                </dd>
                <button
                  type="button"
                  onClick={() => onDiscard(row.id)}
                  aria-label={`Discard ${row.label}`}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-control text-(--text-subtle) transition-[color,background-color] hover:bg-(--surface-200) hover:text-(--text)"
                >
                  <XIcon size={14} />
                </button>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </>
  );
}
