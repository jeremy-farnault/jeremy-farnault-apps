"use client";

import { addFamousPeopleAction } from "@/app/admin/actions";
import type { FamousPerson } from "@/service/adapters";
import { Button } from "@jf/ui";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";

const MAX = 25;

/** The famous-people list with ticks: the ticked ones are added in one go. */
export function FamousPeopleList({ people }: { people: FamousPerson[] }) {
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [added, setAdded] = useState<{ personId: string; name: string }[]>([]);
  const [isPending, startTransition] = useTransition();
  const done = new Set(added.map((a) => a.name));

  const toggle = (id: string) =>
    setTicked((t) => {
      const next = new Set(t);
      if (next.has(id)) next.delete(id);
      else if (next.size < MAX) next.add(id);
      else toast.error(`At most ${MAX} at a time`);
      return next;
    });

  const add = () =>
    startTransition(async () => {
      const result = await addFamousPeopleAction([...ticked]);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setAdded((a) => [...a, ...result.added]);
      setTicked(new Set());
      const skipped = result.skipped.length;
      if (result.added.length > 0) {
        toast.success(
          `Added ${result.added.length}${skipped ? `, skipped ${skipped} (${result.skipped[0]?.reason})` : ""}`
        );
      } else toast.error(`Nobody added: ${result.skipped[0]?.reason ?? "nothing ticked"}`);
    });

  return (
    <div className="flex flex-col gap-4">
      {added.length > 0 && (
        <section className="flex flex-col gap-2 rounded-card voter-card p-4 text-sm">
          <h2 className="font-semibold">Added: pick their photos</h2>
          <ul className="flex flex-wrap gap-x-3 gap-y-1">
            {added.map((a) => (
              <li key={a.personId}>
                <Link href={`/admin/photos/${a.personId}`} className="underline">
                  {a.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <ul className="flex flex-col gap-1.5">
        {people.map((p) => {
          const isAdded = done.has(p.name);
          return (
            <li key={p.wikidataId}>
              <label
                className={`flex items-center gap-3 rounded-control voter-card px-3 py-2 text-sm ${isAdded ? "opacity-50" : "cursor-pointer"}`}
              >
                <input
                  type="checkbox"
                  checked={ticked.has(p.wikidataId)}
                  disabled={isAdded || isPending}
                  onChange={() => toggle(p.wikidataId)}
                  className="size-4"
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-medium">{p.name}</span>
                  {p.description && (
                    <span className="truncate text-xs text-(--text-subtle)">{p.description}</span>
                  )}
                </span>
                <span
                  className="text-xs tabular-nums text-(--text-subtle)"
                  title="Wikipedia languages"
                >
                  {p.sitelinks}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <div className="sticky bottom-4 flex justify-end">
        <Button onClick={add} disabled={ticked.size === 0 || isPending}>
          {isPending ? "Adding…" : `Add ${ticked.size || ""}`.trim()}
        </Button>
      </div>
    </div>
  );
}
