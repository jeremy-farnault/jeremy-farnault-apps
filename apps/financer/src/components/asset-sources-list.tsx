"use client";

import {
  addAssetEntry,
  deleteAssetEntry,
  deleteAssetSource,
  updateAssetEntry,
  updateAssetSource,
  updateAssetSourceColor,
} from "@/lib/actions";
import {
  ASSET_KINDS,
  ASSET_KIND_LABELS,
  type AssetKind,
  isAssetKind,
  kindChangeFlipsSign,
  kindChangeRefusal,
} from "@/lib/asset-kinds";
import { ASSET_SOURCE_COLORS, FALLBACK_COLOR } from "@/lib/constants";
import type { AssetEntryRow, AssetSourceRow } from "@/lib/queries";
import { unwrap } from "@jf/auth/action";
import {
  ActionModal,
  COLOR_PALETTE,
  ColorPicker,
  Select,
  SelectItem,
  Switch,
  TextInput,
} from "@jf/ui";
import { ArrowRightIcon, PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";

function formatMonth(month: string): string {
  return new Date(`${month}-01`).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

interface AssetSourcesListProps {
  sources: AssetSourceRow[];
  month: string;
  entries: AssetEntryRow[];
}

export function AssetSourcesList({ sources, month, entries }: AssetSourcesListProps) {
  const [editingSource, setEditingSource] = useState<AssetSourceRow | null>(null);
  const [deletingSource, setDeletingSource] = useState<AssetSourceRow | null>(null);
  const [loggingSource, setLoggingSource] = useState<AssetSourceRow | null>(null);
  const [coloringSourceId, setColoringSourceId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState("");
  const [kind, setKind] = useState<AssetKind>("asset");
  const [locked, setLocked] = useState(false);
  const [investable, setInvestable] = useState(true);
  const [logValue, setLogValue] = useState("");
  const [logValueError, setLogValueError] = useState<string | undefined>();
  const [editingEntry, setEditingEntry] = useState<AssetEntryRow | null>(null);
  const [deletingEntryId, setDeletingEntryId] = useState<string | null>(null);
  const [editEntryValue, setEditEntryValue] = useState("");
  const [editEntryValueError, setEditEntryValueError] = useState<string | undefined>();
  const [isPending, startTransition] = useTransition();

  const entriesBySource = new Map<string, AssetEntryRow[]>();
  for (const entry of entries) {
    const list = entriesBySource.get(entry.sourceId) ?? [];
    list.push(entry);
    entriesBySource.set(entry.sourceId, list);
  }

  function openEdit(source: AssetSourceRow) {
    setEditingSource(source);
    setName(source.name);
    setCurrency(source.currency);
    setKind(source.kind);
    setLocked(source.kind === "debt" ? false : source.locked);
    // A debt turned back into an asset starts investable, like a new source.
    setInvestable(source.kind === "debt" ? true : source.investable);
  }

  function handleEditClose() {
    setEditingSource(null);
    setName("");
    setCurrency("");
    setKind("asset");
    setLocked(false);
    setInvestable(true);
  }

  function handleEditSubmit() {
    if (!editingSource || !name.trim() || !currency.trim()) return;
    startTransition(async () => {
      try {
        await unwrap(
          updateAssetSource(editingSource.id, {
            name,
            currency,
            kind,
            locked,
            investable,
          })
        );
        toast.success("Source updated");
        handleEditClose();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  function handleDeleteConfirm() {
    if (!deletingSource) return;
    startTransition(async () => {
      try {
        await unwrap(deleteAssetSource(deletingSource.id));
        toast.success("Source deleted");
        setDeletingSource(null);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  function openLog(source: AssetSourceRow) {
    setLoggingSource(source);
    setLogValue("");
  }

  function handleLogClose() {
    setLoggingSource(null);
    setLogValue("");
    setLogValueError(undefined);
  }

  function handleLogSubmit() {
    if (!loggingSource) return;
    if (!logValue.trim() || Number.isNaN(Number(logValue)) || Number(logValue) < 0) {
      setLogValueError("Enter a valid amount");
      return;
    }
    startTransition(async () => {
      try {
        await unwrap(addAssetEntry(loggingSource.id, month, logValue));
        toast.success("Amount logged");
        handleLogClose();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  function openEditEntry(entry: AssetEntryRow) {
    setEditingEntry(entry);
    // A debt is stored negative; the user always edits the positive amount owed.
    setEditEntryValue(String(Math.abs(entry.value)));
  }

  function handleEditEntryClose() {
    setEditingEntry(null);
    setEditEntryValue("");
    setEditEntryValueError(undefined);
  }

  function handleEditEntrySubmit() {
    if (!editingEntry) return;
    if (
      !editEntryValue.trim() ||
      Number.isNaN(Number(editEntryValue)) ||
      Number(editEntryValue) < 0
    ) {
      setEditEntryValueError("Enter a valid amount");
      return;
    }
    startTransition(async () => {
      try {
        await unwrap(updateAssetEntry(editingEntry.id, editEntryValue));
        toast.success("Entry updated");
        handleEditEntryClose();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  function handleDeleteEntryConfirm() {
    if (!deletingEntryId) return;
    startTransition(async () => {
      try {
        await unwrap(deleteAssetEntry(deletingEntryId));
        toast.success("Entry deleted");
        setDeletingEntryId(null);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  function handleColorChange(sourceId: string, color: string) {
    setColoringSourceId(null);
    startTransition(async () => {
      try {
        await unwrap(updateAssetSourceColor(sourceId, color));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  if (sources.length === 0) {
    return <p className="text-sm text-(--text-muted)">No asset sources yet.</p>;
  }

  // Index in the full list, so each source keeps its fallback colour across the two sections.
  const indexed = sources.map((source, index) => ({ source, index }));
  const assetSources = indexed.filter(({ source }) => source.kind !== "debt");
  const debtSources = indexed.filter(({ source }) => source.kind === "debt");

  function renderGroup(group: typeof indexed) {
    return (
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {group.map(({ source, index }) => {
          const effectiveColor =
            source.color ??
            ASSET_SOURCE_COLORS[index % ASSET_SOURCE_COLORS.length] ??
            FALLBACK_COLOR;
          return (
            <li
              key={source.id}
              style={{ borderLeft: `4px solid ${effectiveColor}` }}
              className="flex flex-col gap-2 rounded-[12px] bg-(--surface-100) surface-blur p-3"
            >
              <div className="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setColoringSourceId(coloringSourceId === source.id ? null : source.id)
                  }
                  title="Change color"
                  style={{
                    width: 12,
                    height: 12,
                    flexShrink: 0,
                    borderRadius: "50%",
                    backgroundColor: effectiveColor,
                    border: "1px solid rgba(0,0,0,0.15)",
                    cursor: "pointer",
                    padding: 0,
                  }}
                />
                <span className="truncate text-sm font-medium text-(--text)">{source.name}</span>
                <span className="shrink-0 text-xs text-(--text-muted)">{source.currency}</span>
              </div>
              {coloringSourceId === source.id && (
                <div className="pt-1 pb-0.5">
                  <ColorPicker
                    palette={COLOR_PALETTE}
                    value={effectiveColor}
                    onChange={(color) => handleColorChange(source.id, color)}
                  />
                </div>
              )}
              {(entriesBySource.get(source.id) ?? []).map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between rounded-[8px] bg-(--surface-150) px-2 py-1"
                >
                  <span className="text-sm text-(--text-secondary)">
                    {Math.abs(entry.value).toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                    {source.kind === "debt" && " owed"}
                  </span>
                  {/* An account's value is written from its holdings: edited on Portfolio. */}
                  {source.kind !== "holdings" && (
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => openEditEntry(entry)}
                        aria-label="Edit entry"
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text)"
                      >
                        <PencilSimpleIcon size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingEntryId(entry.id)}
                        aria-label="Delete entry"
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text)"
                      >
                        <TrashIcon size={14} />
                      </button>
                    </div>
                  )}
                </div>
              ))}
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => openEdit(source)}
                  aria-label="Edit source"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text)"
                >
                  <PencilSimpleIcon size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => setDeletingSource(source)}
                  aria-label="Delete source"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text)"
                >
                  <TrashIcon size={16} />
                </button>
                {source.kind === "holdings" ? (
                  <Link
                    href={`/?view=portfolio&sub=allocation&month=${month}`}
                    className="ml-auto flex h-7 items-center gap-1 px-3 rounded-[8px] text-xs font-medium text-(--text-secondary) bg-(--surface-150) hover:bg-(--surface-200) transition-colors"
                  >
                    Holdings
                    <ArrowRightIcon size={12} />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => openLog(source)}
                    className="ml-auto h-7 px-3 rounded-[8px] text-xs font-medium text-(--text-secondary) bg-(--surface-150) hover:bg-(--surface-200) transition-colors"
                  >
                    + Log
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <>
      {assetSources.length > 0 && renderGroup(assetSources)}
      {debtSources.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium text-(--text-secondary)">Debts</h3>
          {renderGroup(debtSources)}
        </div>
      )}

      <ActionModal
        isOpen={!!editingSource}
        onClose={handleEditClose}
        size="small"
        title="Edit source"
        content={
          <div className="flex flex-col gap-3">
            <TextInput value={name} onChange={setName} placeholder="Name" />
            <TextInput value={currency} onChange={setCurrency} placeholder="Currency (e.g. EUR)" />
            <Select
              value={kind}
              onValueChange={(v) => isAssetKind(v) && setKind(v)}
              placeholder="Kind"
            >
              {ASSET_KINDS.map((k) => (
                <SelectItem key={k} value={k}>
                  {ASSET_KIND_LABELS[k]}
                </SelectItem>
              ))}
            </Select>
            {editingSource &&
              kindChangeRefusal(editingSource.kind, kind, editingSource.hasHoldings) && (
                <p className="text-xs text-red-500">
                  {kindChangeRefusal(editingSource.kind, kind, editingSource.hasHoldings)}
                </p>
              )}
            {editingSource?.hasEntries && kindChangeFlipsSign(editingSource.kind, kind) && (
              <p className="text-xs text-(--text-muted)">
                {kind === "debt"
                  ? "Every amount logged for this source becomes an amount owed."
                  : "Every amount logged for this source becomes an amount owned."}
              </p>
            )}
            {editingSource && editingSource.kind !== "holdings" && kind === "holdings" && (
              <p className="text-xs text-(--text-muted)">
                Past amounts stay. From the first month you enter its holdings on the Portfolio tab,
                its value comes from them.
              </p>
            )}
            {kind !== "debt" && (
              <Switch
                checked={locked}
                onCheckedChange={setLocked}
                label="Locked until retirement (left out of runway)"
              />
            )}
            {kind !== "debt" && (
              <Switch
                checked={investable}
                onCheckedChange={setInvestable}
                label="Investable (counts in the Portfolio tab's investable picture)"
              />
            )}
          </div>
        }
        primaryButton={{ label: "Save", loading: isPending, onClick: handleEditSubmit }}
        secondaryButton={{ label: "Cancel", onClick: handleEditClose }}
        closeOnBackdropClick={!isPending}
        closeOnEscapeKeyDown={!isPending}
      />

      <ActionModal
        isOpen={!!deletingSource}
        onClose={() => setDeletingSource(null)}
        size="small"
        title="Delete source?"
        content={
          <div className="flex flex-col gap-2">
            <p className="text-sm text-(--text-secondary)">
              Are you sure you want to delete{" "}
              <span className="font-medium">{deletingSource?.name}</span>?
            </p>
            {deletingSource?.hasEntries && (
              <p className="text-sm text-red-500">
                This will also delete all logged amounts for this source.
              </p>
            )}
          </div>
        }
        primaryButton={{ label: "Delete", loading: isPending, onClick: handleDeleteConfirm }}
        secondaryButton={{ label: "Cancel", onClick: () => setDeletingSource(null) }}
        closeOnBackdropClick={!isPending}
        closeOnEscapeKeyDown={!isPending}
      />

      <ActionModal
        isOpen={!!editingEntry}
        onClose={handleEditEntryClose}
        size="small"
        title="Edit entry"
        content={
          <div className="flex flex-col gap-3">
            <TextInput
              value={editEntryValue}
              onChange={(v) => {
                setEditEntryValue(v);
                setEditEntryValueError(undefined);
              }}
              placeholder="Amount"
            />
            {editEntryValueError && <p className="text-xs text-red-500">{editEntryValueError}</p>}
          </div>
        }
        primaryButton={{ label: "Save", loading: isPending, onClick: handleEditEntrySubmit }}
        secondaryButton={{ label: "Cancel", onClick: handleEditEntryClose }}
        closeOnBackdropClick={!isPending}
        closeOnEscapeKeyDown={!isPending}
      />

      <ActionModal
        isOpen={!!deletingEntryId}
        onClose={() => setDeletingEntryId(null)}
        size="small"
        title="Delete entry?"
        content={
          <p className="text-sm text-(--text-secondary)">
            Are you sure you want to delete this entry?
          </p>
        }
        primaryButton={{ label: "Delete", loading: isPending, onClick: handleDeleteEntryConfirm }}
        secondaryButton={{ label: "Cancel", onClick: () => setDeletingEntryId(null) }}
        closeOnBackdropClick={!isPending}
        closeOnEscapeKeyDown={!isPending}
      />

      <ActionModal
        isOpen={!!loggingSource}
        onClose={handleLogClose}
        size="small"
        title="Log amount"
        content={
          <div className="flex flex-col gap-3">
            <p className="text-sm text-(--text-muted)">
              {loggingSource?.name} · {loggingSource?.currency} · {formatMonth(month)}
              {loggingSource?.kind === "debt" && " · amount owed"}
            </p>
            <TextInput
              value={logValue}
              onChange={(v) => {
                setLogValue(v);
                setLogValueError(undefined);
              }}
              placeholder="Amount"
            />
            {logValueError && <p className="text-xs text-red-500">{logValueError}</p>}
          </div>
        }
        primaryButton={{ label: "Save", loading: isPending, onClick: handleLogSubmit }}
        secondaryButton={{ label: "Cancel", onClick: handleLogClose }}
        closeOnBackdropClick={!isPending}
        closeOnEscapeKeyDown={!isPending}
      />
    </>
  );
}
