"use client";

import { type TagOwner, setLabels, setSplits } from "@/lib/actions";
import { unwrap } from "@jf/auth/action";
import {
  ASSET_CLASSES,
  ASSET_CLASS_LABELS,
  ASSET_CLASS_SHORT_LABELS,
  type AssetClass,
  REGIONS,
  REGION_LABELS,
  REGION_SHORT_LABELS,
  type Region,
  type SplitDimension,
  type SplitPart,
  type Splits,
  UNTAGGED,
  UNTAGGED_LABEL,
  isCompleteSplit,
  parseLabels,
  splitSum,
} from "@jf/financer-portfolio";
import { ActionModal, Select, SelectItem, TextInput, cn } from "@jf/ui";
import { MinusIcon, PlusIcon } from "@phosphor-icons/react";
import { type ReactNode, createContext, useContext, useState, useTransition } from "react";
import { toast } from "sonner";

export function assetClassLabel(bucket: string): string {
  return ASSET_CLASS_LABELS[bucket as AssetClass] ?? UNTAGGED_LABEL;
}

export function regionLabel(bucket: string): string {
  return REGION_LABELS[bucket as Region] ?? UNTAGGED_LABEL;
}

function formatPercent(percent: number): string {
  return String(Number(percent.toFixed(3)));
}

/** How each dimension is named in the chips and the modal, and the buckets it offers. */
const DIMENSIONS: Record<
  SplitDimension,
  {
    title: string;
    missing: string;
    buckets: readonly string[];
    label: (bucket: string) => string;
    short: (bucket: string) => string;
  }
> = {
  assetClass: {
    title: "Asset class",
    missing: "+ Asset class",
    buckets: ASSET_CLASSES,
    label: assetClassLabel,
    short: (b) => ASSET_CLASS_SHORT_LABELS[b as AssetClass] ?? b,
  },
  region: {
    title: "Region",
    missing: "+ Region",
    buckets: REGIONS,
    label: regionLabel,
    short: (b) => REGION_SHORT_LABELS[b as Region] ?? b,
  },
};

const DIMENSION_ORDER: SplitDimension[] = ["assetClass", "region"];

/** A dimension's parts as one chip: the tag's name, or the split ("NA 60 · EU 25 · EM 15"). */
function chipText(dimension: SplitDimension, parts: SplitPart[]): string {
  const { label, short } = DIMENSIONS[dimension];
  const [only] = parts;
  if (parts.length === 1 && only && only.percent === 100) return label(only.bucket);
  return parts.map((p) => `${short(p.bucket)} ${formatPercent(p.percent)}`).join(" · ");
}

/**
 * A holding's or an asset's tags or splits as chips; tapping them opens the tag modal. A split
 * that doesn't sum to 100% shows red, with its sum.
 */
export function TagChips({
  name,
  splits,
  labels,
  onEdit,
}: {
  name: string;
  splits: Splits;
  /** Its free labels, shown after the tags. */
  labels: string[];
  onEdit: () => void;
}) {
  const chip = "rounded-full px-2 py-0.5 text-[11px]";
  return (
    <button
      type="button"
      onClick={onEdit}
      aria-label={`Tag ${name}`}
      className="flex flex-wrap items-center gap-1 self-start rounded-full hover:opacity-80"
    >
      {DIMENSION_ORDER.map((dimension) => {
        const parts = splits[dimension];
        if (parts.length === 0) {
          return (
            <span
              key={dimension}
              className={`${chip} border border-dashed border-(--border) text-(--text-muted)`}
            >
              {DIMENSIONS[dimension].missing}
            </span>
          );
        }
        const complete = isCompleteSplit(parts);
        return (
          <span
            key={dimension}
            className={cn(
              chip,
              complete
                ? "bg-(--surface-200) text-(--text-secondary)"
                : "border border-(--error) text-(--error)"
            )}
          >
            {chipText(dimension, parts)}
            {!complete && ` (${formatPercent(splitSum(parts))}%)`}
          </span>
        );
      })}
      {labels.map((label) => (
        <span
          key={label}
          className={`${chip} border border-(--border-strong) text-(--text-secondary)`}
        >
          {label}
        </span>
      ))}
    </button>
  );
}

/** What the tag modal is open for. */
export type TagTarget = { owner: TagOwner; name: string; splits: Splits; labels: string[] };

const TagModalContext = createContext<(target: TagTarget) => void>(() => {});

/** Opens the Portfolio tab's one tag modal, from a chip or a checklist item. */
export function useTagModal(): (target: TagTarget) => void {
  return useContext(TagModalContext);
}

/** Holds the Portfolio tab's tag modal, so anything inside can open it. */
export function TagModalProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<TagTarget | null>(null);
  return (
    <TagModalContext.Provider value={setTarget}>
      {children}
      <TagModal target={target} onClose={() => setTarget(null)} />
    </TagModalContext.Provider>
  );
}

/** One split row being edited: the percentage is text until it's saved. */
type DraftRow = { id: number; bucket: string; percent: string };

// Row ids, so a row keeps its own inputs when one above it is removed.
let nextRowId = 0;

function draftRow(bucket = "", percent = ""): DraftRow {
  nextRowId += 1;
  return { id: nextRowId, bucket, percent };
}

/** One dimension in the modal: a single tag, or a split across several buckets. */
type DraftDimension = { mode: "one" | "split"; one: string; rows: DraftRow[] };

function draftOf(parts: SplitPart[]): DraftDimension {
  const [first] = parts;
  const isTag = parts.length === 0 || (parts.length === 1 && first?.percent === 100);
  return {
    mode: isTag ? "one" : "split",
    one: first?.bucket ?? UNTAGGED,
    rows: parts.map((p) => draftRow(p.bucket, formatPercent(p.percent))),
  };
}

function parsePercent(text: string): number {
  return Number(text.trim().replace(",", "."));
}

/** A draft's parts, or the reason it can't be saved. Rows without a bucket are ignored. */
function partsOf(draft: DraftDimension, title: string): SplitPart[] | string {
  if (draft.mode === "one") {
    return draft.one === UNTAGGED ? [] : [{ bucket: draft.one, percent: 100 }];
  }
  const rows = draft.rows.filter((r) => r.bucket);
  if (new Set(rows.map((r) => r.bucket)).size !== rows.length) {
    return `${title}: each one can appear once in the split`;
  }
  const parts = rows.map((r) => ({ bucket: r.bucket, percent: parsePercent(r.percent) }));
  if (parts.some((p) => !Number.isFinite(p.percent) || p.percent <= 0 || p.percent > 100)) {
    return `${title}: each percentage must be above 0 and at most 100`;
  }
  return parts;
}

/** Sets an asset class and a region, each a single tag or a split, on a holding or an asset. */
function TagModal({ target, onClose }: { target: TagTarget | null; onClose: () => void }) {
  const [drafts, setDrafts] = useState<Record<SplitDimension, DraftDimension>>({
    assetClass: draftOf([]),
    region: draftOf([]),
  });
  const [labelText, setLabelText] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [openFor, setOpenFor] = useState<TagTarget | null>(null);
  const [isPending, startTransition] = useTransition();

  // Start from the target's splits each time the modal opens for one.
  if (target !== openFor) {
    setOpenFor(target);
    setDrafts({
      assetClass: draftOf(target?.splits.assetClass ?? []),
      region: draftOf(target?.splits.region ?? []),
    });
    setLabelText(target?.labels.join(", ") ?? "");
    setError(undefined);
  }

  function update(dimension: SplitDimension, draft: DraftDimension) {
    setDrafts((current) => ({ ...current, [dimension]: draft }));
    setError(undefined);
  }

  function handleSubmit() {
    if (!target) return;
    const splits = {} as Splits;
    for (const dimension of DIMENSION_ORDER) {
      const parts = partsOf(drafts[dimension], DIMENSIONS[dimension].title);
      if (typeof parts === "string") {
        setError(parts);
        return;
      }
      splits[dimension] = parts;
    }
    const labels = parseLabels(labelText);
    const labelsChanged = labels.join(",") !== target.labels.join(",");
    startTransition(async () => {
      try {
        await unwrap(setSplits(target.owner, splits));
        if (labelsChanged) await unwrap(setLabels(target.owner, labels));
        toast.success(`${target.name} tagged`);
        onClose();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  return (
    <ActionModal
      isOpen={!!target}
      onClose={onClose}
      size="small"
      title="Tags"
      content={
        <div className="flex flex-col gap-4">
          <p className="text-sm text-(--text-muted)">{target?.name}</p>
          {DIMENSION_ORDER.map((dimension) => (
            <DimensionEditor
              key={dimension}
              dimension={dimension}
              draft={drafts[dimension]}
              onChange={(draft) => update(dimension, draft)}
            />
          ))}
          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium text-(--text-secondary)">Labels</p>
            <TextInput
              value={labelText}
              onChange={(text) => {
                setLabelText(text);
                setError(undefined);
              }}
              placeholder="e.g. kids, emergency"
            />
            <p className="text-xs text-(--text-muted)">
              Separated by commas. Your own groups, totalled on this tab; they never change the
              allocation.
            </p>
          </div>
          {error && <p className="text-xs text-(--error)">{error}</p>}
        </div>
      }
      primaryButton={{ label: "Save", loading: isPending, onClick: handleSubmit }}
      secondaryButton={{ label: "Cancel", onClick: onClose }}
      closeOnBackdropClick={!isPending}
      closeOnEscapeKeyDown={!isPending}
    />
  );
}

/** One dimension: a One / Split switch, then a single select or the split's rows and sum. */
function DimensionEditor({
  dimension,
  draft,
  onChange,
}: {
  dimension: SplitDimension;
  draft: DraftDimension;
  onChange: (draft: DraftDimension) => void;
}) {
  const { title, buckets, label } = DIMENSIONS[dimension];

  function setMode(mode: DraftDimension["mode"]) {
    if (mode === draft.mode) return;
    if (mode === "split") {
      // Start the split from the single tag, at 100%.
      const rows =
        draft.rows.length > 0
          ? draft.rows
          : draft.one === UNTAGGED
            ? [draftRow()]
            : [draftRow(draft.one, "100")];
      onChange({ ...draft, mode, rows });
    } else {
      onChange({ ...draft, mode, one: draft.rows.find((r) => r.bucket)?.bucket ?? draft.one });
    }
  }

  function setRow(row: DraftRow) {
    onChange({ ...draft, rows: draft.rows.map((r) => (r.id === row.id ? row : r)) });
  }

  const sum = draft.rows.reduce((total, r) => {
    const percent = parsePercent(r.percent);
    return r.bucket && Number.isFinite(percent) ? total + percent : total;
  }, 0);
  const complete = Math.abs(sum - 100) < 0.001;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-(--text-secondary)">{title}</p>
        <div className="flex gap-0.5 rounded-control bg-(--surface-150) p-0.5">
          {(["one", "split"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setMode(mode)}
              aria-pressed={draft.mode === mode}
              className={cn(
                "h-6 rounded-control px-2 text-[11px] font-medium transition-colors",
                draft.mode === mode
                  ? "bg-(--primary) text-(--text-on-strong-hue)"
                  : "text-(--text-secondary) hover:bg-(--surface-200)"
              )}
            >
              {mode === "one" ? "One" : "Split"}
            </button>
          ))}
        </div>
      </div>
      {draft.mode === "one" ? (
        <Select value={draft.one} onValueChange={(one) => onChange({ ...draft, one })}>
          <SelectItem value={UNTAGGED}>{UNTAGGED_LABEL}</SelectItem>
          {buckets.map((b) => (
            <SelectItem key={b} value={b}>
              {label(b)}
            </SelectItem>
          ))}
        </Select>
      ) : (
        <>
          {draft.rows.map((row) => (
            <div key={row.id} className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <Select
                  value={row.bucket}
                  onValueChange={(bucket) => setRow({ ...row, bucket })}
                  placeholder={title}
                >
                  {buckets.map((b) => (
                    <SelectItem key={b} value={b}>
                      {label(b)}
                    </SelectItem>
                  ))}
                </Select>
              </div>
              <div className="w-20 shrink-0">
                <TextInput
                  value={row.percent}
                  onChange={(percent) => setRow({ ...row, percent })}
                  placeholder="%"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  onChange({ ...draft, rows: draft.rows.filter((r) => r.id !== row.id) })
                }
                aria-label="Remove row"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text)"
              >
                <MinusIcon size={14} />
              </button>
            </div>
          ))}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onChange({ ...draft, rows: [...draft.rows, draftRow()] })}
              className="flex h-7 items-center gap-1 rounded-control bg-(--surface-150) px-3 text-xs font-medium text-(--text-secondary) hover:bg-(--surface-200)"
            >
              <PlusIcon size={12} />
              Add row
            </button>
            <span className={cn("text-xs", complete ? "text-(--text-muted)" : "text-(--error)")}>
              Total {formatPercent(sum)}%
            </span>
          </div>
          {!complete && sum > 0 && (
            <p className="text-xs text-(--text-muted)">
              {sum < 100
                ? "Saved as it is; the rest counts as untagged until it reaches 100%."
                : "Saved as it is; it's scaled down to 100% in the allocation."}
            </p>
          )}
        </>
      )}
    </div>
  );
}
