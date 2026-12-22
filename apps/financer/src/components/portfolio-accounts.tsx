"use client";

import {
  createHolding,
  deleteHolding,
  removeHoldingValue,
  setHoldingValue,
  startHoldingsMonth,
  updateHolding,
} from "@/lib/actions";
import { ASSET_SOURCE_COLORS, CURRENCIES, FALLBACK_COLOR } from "@/lib/constants";
import { parseHoldingValue, penceInPounds } from "@/lib/holdings";
import type { HoldingPoint } from "@/lib/performance";
import type { PortfolioAccount, PortfolioHolding } from "@/lib/queries";
import { unwrap } from "@jf/auth/action";
import { NO_SPLITS, type Splits } from "@jf/financer-portfolio";
import { ActionModal, Select, SelectItem, TextInput } from "@jf/ui";
import { formatMonth } from "@jf/ui/dates";
import { formatAmount } from "@jf/ui/numbers";
import {
  ArrowCounterClockwiseIcon,
  CaretRightIcon,
  CheckIcon,
  PlusIcon,
} from "@phosphor-icons/react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { HoldingValueLine } from "./performance-charts";
import { FlowField } from "./portfolio-flow";
import { TagChips, useTagModal } from "./portfolio-tags";

/** The id of an account's card, so the checklist can scroll to it. */
export function accountAnchor(accountId: string): string {
  return `portfolio-account-${accountId}`;
}

function formatQuantity(quantity: number): string {
  return quantity.toLocaleString("en-US", { maximumFractionDigits: 6 });
}

function isValidAmount(input: string): boolean {
  return !!input.trim() && !Number.isNaN(Number(input)) && Number(input) >= 0;
}

/**
 * One holding and its value input for the month, saved on Enter or with the tick. Its name
 * opens the edit modal; below it, the ticker, the quantity and the value in the home currency,
 * then its tags or splits, which open the tag modal.
 */
function HoldingRow({
  holding,
  month,
  homeCurrency,
  splits,
  labels,
  history,
  lastMonth,
  onEdit,
  onTag,
}: {
  holding: PortfolioHolding;
  /** Last month's value, shown as the placeholder (the Month Wizard). */
  lastMonth?: number | undefined;
  month: string;
  homeCurrency: string;
  splits: Splits;
  labels: string[];
  /** Its value over time; empty before its first value. */
  history: HoldingPoint[];
  onEdit: () => void;
  onTag: () => void;
}) {
  const [showHistory, setShowHistory] = useState(false);
  const saved = holding.value === null ? "" : holding.value.toFixed(2);
  const [draft, setDraft] = useState(saved);
  const [error, setError] = useState<string | undefined>();
  const [isPending, startTransition] = useTransition();
  const dirty = draft.trim() !== saved;
  const inPounds = penceInPounds(draft, holding.currency);

  function save() {
    if (!dirty || isPending) return;
    const value = parseHoldingValue(draft, holding.currency);
    if (value === null) {
      setError("Enter a valid amount");
      return;
    }
    startTransition(async () => {
      try {
        await unwrap(
          setHoldingValue(holding.id, month, {
            value,
            quantity: holding.quantity === null ? "" : String(holding.quantity),
          })
        );
        toast.success(`${holding.name} saved`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  const details = [
    holding.ticker,
    holding.quantity !== null && `qty ${formatQuantity(holding.quantity)}`,
    holding.homeValue !== null &&
      holding.currency !== homeCurrency &&
      `≈ ${homeCurrency} ${formatAmount(holding.homeValue)}`,
  ].filter(Boolean);

  return (
    <li className="flex flex-col gap-1 rounded-control bg-(--surface-150) px-2 py-1.5">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Edit ${holding.name}`}
          className="flex min-w-0 flex-1 flex-col items-start text-left rounded-control hover:bg-(--surface-200) px-1 -mx-1"
        >
          <span className="w-full truncate text-sm text-(--text)">{holding.name}</span>
          {details.length > 0 && (
            <span className="w-full truncate text-xs text-(--text-muted)">
              {details.join(" · ")}
            </span>
          )}
        </button>
        <span className="shrink-0 text-xs text-(--text-muted)">{holding.currency}</span>
        <div className="w-28 shrink-0">
          <TextInput
            value={draft}
            onChange={(v) => {
              setDraft(v);
              setError(undefined);
            }}
            onKeyDown={(e) => e.key === "Enter" && save()}
            placeholder={
              lastMonth !== undefined
                ? formatAmount(lastMonth)
                : holding.currency === "GBP"
                  ? "£ or pence"
                  : "Value"
            }
            disabled={isPending}
          />
        </div>
        <button
          type="button"
          onClick={save}
          aria-label={`Save ${holding.name}'s value`}
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text) ${dirty ? "" : "invisible"}`}
        >
          <CheckIcon size={16} />
        </button>
      </div>
      {error && <p className="pl-1 text-xs text-(--error)">{error}</p>}
      {inPounds && !error && (
        <p className="pl-1 text-right text-xs text-(--text-muted)">= {inPounds}</p>
      )}
      <div className="flex items-center justify-between gap-2">
        <TagChips name={holding.name} splits={splits} labels={labels} onEdit={onTag} />
        {history.length > 0 && (
          <button
            type="button"
            onClick={() => setShowHistory(!showHistory)}
            aria-expanded={showHistory}
            className="flex shrink-0 items-center gap-1 rounded-control px-1 text-xs text-(--text-muted) hover:text-(--text)"
          >
            <CaretRightIcon
              size={12}
              className={`transition-transform ${showHistory ? "rotate-90" : ""}`}
            />
            Over time
          </button>
        )}
      </div>
      {showHistory && (
        <HoldingValueLine
          points={history}
          currency={holding.currency}
          homeCurrency={homeCurrency}
        />
      )}
    </li>
  );
}

interface PortfolioAccountsProps {
  accounts: PortfolioAccount[];
  month: string;
  homeCurrency: string;
  /** Each holding's splits, by holding id. */
  holdingSplits: Record<string, Splits>;
  /** Each holding's free labels, by holding id. */
  holdingLabels: Record<string, string[]>;
  /** Each holding's value over time, by holding id. */
  holdingHistory: Record<string, HoldingPoint[]>;
  /** Last month's value per holding id, as placeholders (the Month Wizard). */
  lastMonthValues?: Record<string, number>;
}

// The edit modal's steps: the form, then a confirmation to remove or delete.
type EditStep = "form" | "remove" | "delete";

export function PortfolioAccounts({
  accounts,
  month,
  homeCurrency,
  holdingSplits,
  holdingLabels,
  holdingHistory,
  lastMonthValues,
}: PortfolioAccountsProps) {
  const openTags = useTagModal();
  const [addingTo, setAddingTo] = useState<PortfolioAccount | null>(null);
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState("");
  const [ticker, setTicker] = useState("");
  const [isPending, startTransition] = useTransition();

  function openAdd(account: PortfolioAccount) {
    setAddingTo(account);
    setName("");
    setCurrency(
      (CURRENCIES as readonly string[]).includes(account.currency) ? account.currency : ""
    );
    setTicker("");
  }

  function handleAddClose() {
    setAddingTo(null);
  }

  const [editing, setEditing] = useState<PortfolioHolding | null>(null);
  const [editStep, setEditStep] = useState<EditStep>("form");
  const [editName, setEditName] = useState("");
  const [editCurrency, setEditCurrency] = useState("");
  const [editTicker, setEditTicker] = useState("");
  const [editValue, setEditValue] = useState("");
  const [editQuantity, setEditQuantity] = useState("");
  const [editError, setEditError] = useState<string | undefined>();
  const [isEditPending, startEditTransition] = useTransition();

  function openEdit(holding: PortfolioHolding) {
    setEditing(holding);
    setEditStep("form");
    setEditName(holding.name);
    setEditCurrency(holding.currency);
    setEditTicker(holding.ticker ?? "");
    setEditValue(holding.value === null ? "" : holding.value.toFixed(2));
    setEditQuantity(holding.quantity === null ? "" : String(holding.quantity));
    setEditError(undefined);
  }

  function handleEditClose() {
    setEditing(null);
  }

  function runEdit(work: (holding: PortfolioHolding) => Promise<string>) {
    if (!editing) return;
    const holding = editing;
    startEditTransition(async () => {
      try {
        toast.success(await work(holding));
        handleEditClose();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  function handleEditSubmit() {
    if (!editing) return;
    if (!editName.trim()) {
      setEditError("Enter a name");
      return;
    }
    const typed = editValue.trim();
    const value = typed ? (parseHoldingValue(typed, editCurrency) ?? "") : "";
    const quantity = editQuantity.trim();
    if (typed && !value) {
      setEditError("Enter a valid value");
      return;
    }
    if (quantity && !isValidAmount(quantity)) {
      setEditError("Enter a valid quantity");
      return;
    }
    if (!value && quantity) {
      setEditError("Enter a value for the quantity");
      return;
    }
    const detailsChanged =
      editName.trim() !== editing.name ||
      editCurrency !== editing.currency ||
      editTicker.trim() !== (editing.ticker ?? "");
    const valueChanged =
      !!value &&
      (value !== (editing.value?.toFixed(2) ?? "") ||
        quantity !== (editing.quantity === null ? "" : String(editing.quantity)));
    runEdit(async (holding) => {
      if (detailsChanged) {
        await unwrap(
          updateHolding(holding.id, {
            name: editName,
            currency: editCurrency,
            ticker: editTicker,
          })
        );
      }
      if (valueChanged) {
        await unwrap(setHoldingValue(holding.id, month, { value, quantity }));
      }
      return `${editName.trim()} saved`;
    });
  }

  function handleRemoveConfirm() {
    runEdit(async (holding) => {
      await unwrap(removeHoldingValue(holding.id, month));
      return `${holding.name} removed from ${formatMonth(month)}`;
    });
  }

  function handleDeleteConfirm() {
    runEdit(async (holding) => {
      await unwrap(deleteHolding(holding.id));
      return `${holding.name} deleted`;
    });
  }

  const [startingId, setStartingId] = useState<string | null>(null);
  const [isStartPending, startStartTransition] = useTransition();

  function handleStart(account: PortfolioAccount) {
    setStartingId(account.id);
    startStartTransition(async () => {
      try {
        const from = await unwrap(startHoldingsMonth(account.id, month));
        toast.success(`${account.name} started from ${formatMonth(from)}`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      } finally {
        setStartingId(null);
      }
    });
  }

  function handleAddSubmit() {
    if (!addingTo || !name.trim() || !currency) return;
    startTransition(async () => {
      try {
        await unwrap(createHolding(addingTo.id, { name, currency, ticker }));
        toast.success("Holding added");
        handleAddClose();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  if (accounts.length === 0) {
    return (
      <p className="text-sm text-(--text-muted)">
        No accounts with holdings yet. On the Assets tab, add a source or edit one and pick "Account
        with holdings" as its kind.
      </p>
    );
  }

  return (
    <>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {accounts.map((account, index) => {
          const color =
            account.color ??
            ASSET_SOURCE_COLORS[index % ASSET_SOURCE_COLORS.length] ??
            FALLBACK_COLOR;
          return (
            <li
              key={account.id}
              id={accountAnchor(account.id)}
              style={{ borderLeft: `4px solid ${color}` }}
              className="flex flex-col gap-2 rounded-card bg-(--lift-100) surface-blur p-3 scroll-mt-4"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-sm font-medium text-(--text)">{account.name}</span>
                <span className="shrink-0 text-sm font-semibold text-(--text)">
                  {account.value === null
                    ? `${account.currency} —`
                    : `${account.currency} ${formatAmount(account.value)}`}
                </span>
              </div>
              {account.investable && (
                <FlowField
                  // Reset the input when the month or the recorded flow changes.
                  key={`${account.id}:${month}:${account.flow}`}
                  sourceId={account.id}
                  name={account.name}
                  currency={account.currency}
                  month={month}
                  flow={account.flow}
                />
              )}
              {account.startFrom && (
                <button
                  type="button"
                  onClick={() => handleStart(account)}
                  disabled={isStartPending}
                  className="flex items-center justify-center gap-1.5 h-8 px-3 rounded-control text-xs font-medium text-(--text) bg-(--surface-150) hover:bg-(--surface-200) transition-colors disabled:opacity-60"
                >
                  <ArrowCounterClockwiseIcon size={14} />
                  {startingId === account.id
                    ? "Copying…"
                    : `Start from ${formatMonth(account.startFrom)}`}
                </button>
              )}
              {account.holdings.length === 0 ? (
                <p className="text-xs text-(--text-muted)">No holdings yet.</p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {account.holdings.map((holding) => {
                    const splits = holdingSplits[holding.id] ?? NO_SPLITS;
                    const labels = holdingLabels[holding.id] ?? [];
                    return (
                      <HoldingRow
                        // Reset the input when the month or the saved value changes.
                        key={`${holding.id}:${month}:${holding.value}`}
                        holding={holding}
                        month={month}
                        homeCurrency={homeCurrency}
                        splits={splits}
                        labels={labels}
                        history={holdingHistory[holding.id] ?? []}
                        lastMonth={lastMonthValues?.[holding.id]}
                        onEdit={() => openEdit(holding)}
                        onTag={() =>
                          openTags({
                            owner: { holdingId: holding.id },
                            name: holding.name,
                            splits,
                            labels,
                          })
                        }
                      />
                    );
                  })}
                </ul>
              )}
              <button
                type="button"
                onClick={() => openAdd(account)}
                className="flex items-center gap-1 self-start h-7 px-3 rounded-control text-xs font-medium text-(--text-secondary) bg-(--surface-150) hover:bg-(--surface-200) transition-colors"
              >
                <PlusIcon size={12} />
                Add holding
              </button>
            </li>
          );
        })}
      </ul>

      <ActionModal
        isOpen={!!addingTo}
        onClose={handleAddClose}
        size="small"
        title="Add holding"
        content={
          <div className="flex flex-col gap-3">
            <p className="text-sm text-(--text-muted)">{addingTo?.name}</p>
            <TextInput value={name} onChange={setName} placeholder="Name (e.g. Cash SEK)" />
            <Select value={currency} onValueChange={setCurrency} placeholder="Currency">
              {CURRENCIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </Select>
            <TextInput
              value={ticker}
              onChange={setTicker}
              placeholder="Ticker or ISIN (optional)"
            />
          </div>
        }
        primaryButton={{ label: "Add", loading: isPending, onClick: handleAddSubmit }}
        secondaryButton={{ label: "Cancel", onClick: handleAddClose }}
        closeOnBackdropClick={!isPending}
        closeOnEscapeKeyDown={!isPending}
      />
      <ActionModal
        isOpen={!!editing && editStep === "form"}
        onClose={handleEditClose}
        size="small"
        title="Edit holding"
        content={
          <div className="flex flex-col gap-3">
            <TextInput
              value={editName}
              onChange={(v) => {
                setEditName(v);
                setEditError(undefined);
              }}
              placeholder="Name"
            />
            <Select value={editCurrency} onValueChange={setEditCurrency} placeholder="Currency">
              {CURRENCIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </Select>
            {editing?.value !== null && editCurrency !== editing?.currency && (
              <p className="text-xs text-(--text-muted)">
                Its values in every month are then read as {editCurrency}.
              </p>
            )}
            <TextInput
              value={editTicker}
              onChange={setEditTicker}
              placeholder="Ticker or ISIN (optional)"
            />
            <p className="pt-1 text-xs font-medium text-(--text-secondary)">{formatMonth(month)}</p>
            <div className="flex gap-2">
              <TextInput
                value={editValue}
                onChange={(v) => {
                  setEditValue(v);
                  setEditError(undefined);
                }}
                placeholder={
                  editCurrency === "GBP" ? "Value (£ or pence)" : `Value (${editCurrency})`
                }
                className="flex-1"
              />
              <TextInput
                value={editQuantity}
                onChange={(v) => {
                  setEditQuantity(v);
                  setEditError(undefined);
                }}
                placeholder="Quantity (optional)"
                className="flex-1"
              />
            </div>
            {penceInPounds(editValue, editCurrency) && !editError && (
              <p className="text-xs text-(--text-muted)">
                = {penceInPounds(editValue, editCurrency)}
              </p>
            )}
            {editError && <p className="text-xs text-(--error)">{editError}</p>}
            <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1">
              {editing?.value !== null && (
                <button
                  type="button"
                  onClick={() => setEditStep("remove")}
                  className="text-xs text-(--text-secondary) hover:text-(--text) underline"
                >
                  Remove from {formatMonth(month)}
                </button>
              )}
              <button
                type="button"
                onClick={() => setEditStep("delete")}
                className="text-xs text-(--error) hover:underline"
              >
                Delete holding
              </button>
            </div>
          </div>
        }
        primaryButton={{ label: "Save", loading: isEditPending, onClick: handleEditSubmit }}
        secondaryButton={{ label: "Cancel", onClick: handleEditClose }}
        closeOnBackdropClick={!isEditPending}
        closeOnEscapeKeyDown={!isEditPending}
      />

      <ActionModal
        isOpen={!!editing && editStep === "remove"}
        onClose={handleEditClose}
        size="small"
        title={`Remove from ${formatMonth(month)}?`}
        content={
          <p className="text-sm text-(--text-secondary)">
            <span className="font-medium">{editing?.name}</span> stops counting in{" "}
            {formatMonth(month)}. Its values in other months stay.
          </p>
        }
        primaryButton={{ label: "Remove", loading: isEditPending, onClick: handleRemoveConfirm }}
        secondaryButton={{ label: "Back", onClick: () => setEditStep("form") }}
        closeOnBackdropClick={!isEditPending}
        closeOnEscapeKeyDown={!isEditPending}
      />

      <ActionModal
        isOpen={!!editing && editStep === "delete"}
        onClose={handleEditClose}
        size="small"
        title="Delete holding?"
        content={
          <div className="flex flex-col gap-2">
            <p className="text-sm text-(--text-secondary)">
              Are you sure you want to delete <span className="font-medium">{editing?.name}</span>?
            </p>
            <p className="text-sm text-(--error)">
              Its values in every month go too, and the account's value is recomputed. To mark it
              sold, remove it from a month instead.
            </p>
          </div>
        }
        primaryButton={{ label: "Delete", loading: isEditPending, onClick: handleDeleteConfirm }}
        secondaryButton={{ label: "Back", onClick: () => setEditStep("form") }}
        closeOnBackdropClick={!isEditPending}
        closeOnEscapeKeyDown={!isEditPending}
      />
    </>
  );
}
