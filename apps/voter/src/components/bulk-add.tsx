"use client";

import { type BulkBatchResult, bulkAddBatchAction } from "@/app/admin/actions";
import { JOB_GROUPS, type JobGroup } from "@/lib/job-groups";
import { Button } from "@jf/ui";
import { useRef, useState } from "react";

const GENDERS = [
  { slug: "female", label: "Women" },
  { slug: "male", label: "Men" },
] as const;

const BATCHES = GENDERS.flatMap((g) =>
  JOB_GROUPS.map((j) => ({
    gender: g.slug,
    job: j.slug as JobGroup,
    label: `${g.label}, ${j.label.toLowerCase()}`,
  }))
);

type Progress =
  | { state: "waiting" }
  | { state: "running"; retry: boolean }
  | { state: "done"; result: Extract<BulkBatchResult, { ok: true }> }
  | { state: "failed"; message: string };

/**
 * Adds the best-known people of every gender and job group, one batch after another while
 * the page is open. Stopping and starting again continues: people already added are skipped.
 */
export function BulkAdd() {
  const [limit, setLimit] = useState(150);
  const [progress, setProgress] = useState<Progress[]>(BATCHES.map(() => ({ state: "waiting" })));
  const [running, setRunning] = useState(false);
  const stop = useRef(false);

  const set = (i: number, p: Progress) =>
    setProgress((all) => all.map((old, k) => (k === i ? p : old)));

  const run = async () => {
    stop.current = false;
    setRunning(true);
    setProgress(BATCHES.map(() => ({ state: "waiting" })));
    for (const [i, batch] of BATCHES.entries()) {
      if (stop.current) break;
      let result: BulkBatchResult = { ok: false, message: "" };
      // A batch Wikidata can't answer in time gets one more try.
      for (const retry of [false, true]) {
        set(i, { state: "running", retry });
        try {
          result = await bulkAddBatchAction(batch.gender, batch.job, limit);
        } catch (error) {
          result = { ok: false, message: error instanceof Error ? error.message : "It failed" };
        }
        if (result.ok || stop.current) break;
      }
      set(i, result.ok ? { state: "done", result } : { state: "failed", message: result.message });
    }
    setRunning(false);
  };

  const done = progress.flatMap((p) => (p.state === "done" ? [p.result] : []));
  const total = (key: "added" | "withPhoto") => done.reduce((n, r) => n + r[key], 0);

  return (
    <section className="flex flex-col gap-3 rounded-card voter-card p-4">
      <h2 className="font-semibold">Bulk add</h2>
      <p className="text-sm text-(--text-muted)">
        The best-known people for every gender and job group, {BATCHES.length} batches. People
        already in Voter are skipped, so running it again continues. Photos go live once copied with
        "Copy photos".
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          Per batch
          <input
            type="number"
            min={10}
            max={200}
            step={10}
            value={limit}
            disabled={running}
            onChange={(e) => setLimit(Math.max(10, Math.min(200, Number(e.target.value) || 150)))}
            className="w-20 rounded-control voter-well px-2 py-1.5"
          />
        </label>
        {running ? (
          <Button
            variant="ghost"
            onClick={() => {
              stop.current = true;
            }}
          >
            Stop after this batch
          </Button>
        ) : (
          <Button onClick={run}>Start</Button>
        )}
      </div>
      {(running || done.length > 0) && (
        <p className="text-sm font-medium">
          Added {total("added")} so far, {total("withPhoto")} with a photo.
        </p>
      )}
      <ul className="flex flex-col gap-1 text-sm">
        {BATCHES.map((b, i) => {
          const p = progress[i] ?? { state: "waiting" };
          return (
            <li key={b.label} className="flex justify-between gap-3">
              <span>{b.label}</span>
              <span
                className={
                  p.state === "failed"
                    ? "text-(--error)"
                    : p.state === "running"
                      ? "font-medium"
                      : "text-(--text-subtle)"
                }
              >
                {p.state === "waiting" && "—"}
                {p.state === "running" && (p.retry ? "Trying again…" : "Asking Wikidata…")}
                {p.state === "done" &&
                  `${p.result.added} added, ${p.result.skipped} skipped (of ${p.result.found})`}
                {p.state === "failed" && `Failed: ${p.message}`}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
