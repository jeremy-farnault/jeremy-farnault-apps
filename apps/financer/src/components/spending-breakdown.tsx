"use client";

import {
  deleteSpendingCategory,
  deleteSpendingEntry,
  updateSpendingCategory,
  updateSpendingEntry,
} from "@/lib/actions";
import { CURRENCIES, SPENDING_CATEGORIES } from "@/lib/constants";
import type { SpendingCategoryRow, SpendingEntryRow } from "@/lib/queries";
import type { SpendingBreakdown as Breakdown, SpendingGroup } from "@/lib/view-data";
import { unwrap } from "@jf/auth/action";
import { ActionModal, ConfirmDialog, Select, SelectItem, TextInput, cn } from "@jf/ui";
import { formatAmount } from "@jf/ui/numbers";
import { CaretDownIcon, PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

const iconButton =
  "flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text)";

/**
 * Month › Spending: the month's total, then one row per category ranked by amount, each drawn as
 * a bar behind it. A row opens to its entries (edit, delete) and, for the user's own
 * categories, renaming and deleting the category.
 */
export function SpendingBreakdown({
  breakdown,
  homeCurrency,
  customCategories,
}: {
  breakdown: Breakdown;
  homeCurrency: string;
  customCategories: SpendingCategoryRow[];
}) {
  const [open, setOpen] = useState<string | null>(null);
  const largest = breakdown.groups[0]?.total ?? 0;

  if (breakdown.groups.length === 0) {
    return <p className="text-sm text-(--text-muted)">No spending logged for this month.</p>;
  }

  return (
    <EntryAndCategoryDialogs customCategories={customCategories}>
      {(actions) => (
        <section className="flex flex-col gap-3" aria-label="Spending by category">
          <div className="flex items-baseline justify-between gap-3 px-1">
            <p className="text-sm text-(--text-secondary)">
              <span className="text-2xl font-semibold text-(--text) tabular-nums">
                {formatAmount(breakdown.total)}
              </span>{" "}
              {homeCurrency} spent
            </p>
            {breakdown.hasMissingRate && (
              <p className="text-xs text-(--text-muted)">Some amounts left out: no exchange rate</p>
            )}
          </div>
          <ul className="flex flex-col gap-1.5">
            {breakdown.groups.map((group) => (
              <GroupRow
                key={group.name}
                group={group}
                width={largest > 0 ? group.total / largest : 0}
                isOpen={open === group.name}
                onToggle={() => setOpen(open === group.name ? null : group.name)}
                actions={actions}
              />
            ))}
          </ul>
        </section>
      )}
    </EntryAndCategoryDialogs>
  );
}

interface Actions {
  editEntry: (entry: SpendingEntryRow) => void;
  deleteEntry: (entry: SpendingEntryRow) => void;
  renameCategory: (category: SpendingCategoryRow) => void;
  deleteCategory: (category: SpendingCategoryRow) => void;
}

function GroupRow({
  group,
  width,
  isOpen,
  onToggle,
  actions,
}: {
  group: SpendingGroup;
  width: number;
  isOpen: boolean;
  onToggle: () => void;
  actions: Actions;
}) {
  const panelId = `spending-${group.name.replace(/\W+/g, "-")}`;
  const { category } = group;
  return (
    <li className="flex flex-col gap-1.5">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-controls={panelId}
        className="relative flex min-h-12 items-center gap-2.5 overflow-hidden rounded-card bg-(--lift-100) surface-blur py-2 pr-2 pl-3 text-left hover:bg-(--surface-150)"
      >
        <span
          aria-hidden
          className="absolute inset-y-0 left-0 opacity-30"
          style={{ width: `${width * 100}%`, backgroundColor: group.color }}
        />
        <span
          aria-hidden
          className="relative h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: group.color }}
        />
        <span className="relative min-w-0 flex-1 truncate text-sm font-medium text-(--text)">
          {group.name}
        </span>
        <span className="relative text-sm font-semibold text-(--text) tabular-nums">
          {formatAmount(group.total)}
        </span>
        <span className="relative w-9 text-right text-xs text-(--text-secondary) tabular-nums">
          {Math.round(group.share * 100)}%
        </span>
        <CaretDownIcon
          size={16}
          className={cn(
            "relative mx-1 shrink-0 text-(--text-secondary) transition-transform",
            isOpen && "rotate-180"
          )}
        />
      </button>

      {isOpen && (
        <div id={panelId} className="flex flex-col gap-1 pb-1.5 pl-5">
          {group.entries.length === 0 ? (
            <p className="px-3 py-1 text-sm text-(--text-muted)">Nothing this month.</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {group.entries.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-center gap-2 rounded-control bg-(--lift-100) py-1 pr-1 pl-3"
                >
                  <span className="text-xs text-(--text-muted)">{entry.currency}</span>
                  <span className="flex-1 text-sm font-semibold text-(--text) tabular-nums">
                    {formatAmount(entry.value)}
                  </span>
                  <button
                    type="button"
                    onClick={() => actions.editEntry(entry)}
                    aria-label="Edit entry"
                    className={iconButton}
                  >
                    <PencilSimpleIcon size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => actions.deleteEntry(entry)}
                    aria-label="Delete entry"
                    className={iconButton}
                  >
                    <TrashIcon size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {category && (
            <div className="flex gap-4 px-1 pt-1 text-sm text-(--text-secondary)">
              <button
                type="button"
                onClick={() => actions.renameCategory(category)}
                className="inline-flex items-center gap-1.5 hover:text-(--text)"
              >
                <PencilSimpleIcon size={14} /> Rename
              </button>
              <button
                type="button"
                onClick={() => actions.deleteCategory(category)}
                className="inline-flex items-center gap-1.5 hover:text-(--text)"
              >
                <TrashIcon size={14} /> Delete category
              </button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

/** The edit and delete dialogs for entries and categories, shared by every row. */
function EntryAndCategoryDialogs({
  customCategories,
  children,
}: {
  customCategories: SpendingCategoryRow[];
  children: (actions: Actions) => React.ReactNode;
}) {
  const allCategories = [...SPENDING_CATEGORIES, ...customCategories.map((c) => c.name)].sort(
    (a, b) => a.localeCompare(b)
  );
  const [isPending, startTransition] = useTransition();

  const [editingEntry, setEditingEntry] = useState<SpendingEntryRow | null>(null);
  const [deletingEntry, setDeletingEntry] = useState<SpendingEntryRow | null>(null);
  const [entryCategory, setEntryCategory] = useState("");
  const [entryCurrency, setEntryCurrency] = useState("");
  const [entryValue, setEntryValue] = useState("");
  const [entryValueError, setEntryValueError] = useState<string | undefined>();

  const [renamingCategory, setRenamingCategory] = useState<SpendingCategoryRow | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<SpendingCategoryRow | null>(null);
  const [categoryName, setCategoryName] = useState("");

  const actions: Actions = {
    editEntry(entry) {
      setEditingEntry(entry);
      setEntryCategory(entry.category);
      setEntryCurrency(entry.currency);
      setEntryValue(String(entry.value));
    },
    deleteEntry: setDeletingEntry,
    renameCategory(category) {
      setRenamingCategory(category);
      setCategoryName(category.name);
    },
    deleteCategory: setDeletingCategory,
  };

  function closeEntry() {
    setEditingEntry(null);
    setEntryValueError(undefined);
  }

  function saveEntry() {
    if (!editingEntry) return;
    if (!Number(entryValue) || Number(entryValue) <= 0) {
      setEntryValueError("Enter a positive number");
      return;
    }
    startTransition(async () => {
      try {
        await unwrap(
          updateSpendingEntry(editingEntry.id, {
            category: entryCategory,
            currency: entryCurrency,
            value: entryValue,
          })
        );
        toast.success("Entry updated");
        closeEntry();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  function saveCategory() {
    if (!renamingCategory || !categoryName.trim()) return;
    startTransition(async () => {
      try {
        await unwrap(updateSpendingCategory(renamingCategory.id, { name: categoryName }));
        toast.success("Category updated");
        setRenamingCategory(null);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  return (
    <>
      {children(actions)}

      <ActionModal
        isOpen={!!editingEntry}
        onClose={closeEntry}
        size="small"
        title="Edit entry"
        content={
          <div className="flex flex-col gap-3">
            <Select value={entryCategory} onValueChange={setEntryCategory} placeholder="Category">
              {allCategories.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </Select>
            <Select value={entryCurrency} onValueChange={setEntryCurrency} placeholder="Currency">
              {CURRENCIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </Select>
            <TextInput
              value={entryValue}
              onChange={(v) => {
                setEntryValue(v);
                setEntryValueError(undefined);
              }}
              placeholder="Amount"
            />
            {entryValueError && <p className="text-xs text-(--error)">{entryValueError}</p>}
          </div>
        }
        primaryButton={{ label: "Save", loading: isPending, onClick: saveEntry }}
        secondaryButton={{ label: "Cancel", onClick: closeEntry }}
        closeOnBackdropClick={!isPending}
        closeOnEscapeKeyDown={!isPending}
      />

      <ConfirmDialog
        isOpen={!!deletingEntry}
        onClose={() => setDeletingEntry(null)}
        title="Delete entry?"
        content={
          <p className="text-sm text-(--text-secondary)">
            Are you sure you want to delete this entry?
          </p>
        }
        onConfirm={async () => {
          if (!deletingEntry) return;
          await unwrap(deleteSpendingEntry(deletingEntry.id));
          toast.success("Entry deleted");
        }}
      />

      <ActionModal
        isOpen={!!renamingCategory}
        onClose={() => setRenamingCategory(null)}
        size="small"
        title="Rename category"
        content={<TextInput value={categoryName} onChange={setCategoryName} placeholder="Name" />}
        primaryButton={{ label: "Save", loading: isPending, onClick: saveCategory }}
        secondaryButton={{ label: "Cancel", onClick: () => setRenamingCategory(null) }}
        closeOnBackdropClick={!isPending}
        closeOnEscapeKeyDown={!isPending}
      />

      <ConfirmDialog
        isOpen={!!deletingCategory}
        onClose={() => setDeletingCategory(null)}
        title="Delete category?"
        content={
          <div className="flex flex-col gap-2">
            <p className="text-sm text-(--text-secondary)">
              Are you sure you want to delete{" "}
              <span className="font-medium">{deletingCategory?.name}</span>?
            </p>
            {deletingCategory?.hasEntries && (
              <p className="text-sm text-(--error)">
                This category has transactions assigned to it and cannot be deleted.
              </p>
            )}
          </div>
        }
        disabled={deletingCategory?.hasEntries}
        onConfirm={async () => {
          if (!deletingCategory) return;
          await unwrap(deleteSpendingCategory(deletingCategory.id));
          toast.success("Category deleted");
        }}
      />
    </>
  );
}
