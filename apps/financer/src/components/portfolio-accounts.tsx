"use client";

import { createHolding, setHoldingValue } from "@/lib/actions";
import { ASSET_SOURCE_COLORS, CURRENCIES, FALLBACK_COLOR } from "@/lib/constants";
import type { PortfolioAccount, PortfolioHolding } from "@/lib/queries";
import { ActionModal, Select, SelectItem, TextInput } from "@jf/ui";
import { CheckIcon, PlusIcon } from "@phosphor-icons/react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

function formatAmount(value: number): string {
  return value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function isValidAmount(input: string): boolean {
  return !!input.trim() && !Number.isNaN(Number(input)) && Number(input) >= 0;
}

/** One holding and its value input for the month: saved on Enter or with the tick. */
function HoldingRow({ holding, month }: { holding: PortfolioHolding; month: string }) {
  const saved = holding.value === null ? "" : holding.value.toFixed(2);
  const [draft, setDraft] = useState(saved);
  const [error, setError] = useState<string | undefined>();
  const [isPending, startTransition] = useTransition();
  const dirty = draft.trim() !== saved;

  function save() {
    if (!dirty || isPending) return;
    if (!isValidAmount(draft)) {
      setError("Enter a valid amount");
      return;
    }
    startTransition(async () => {
      try {
        await setHoldingValue(holding.id, month, { value: draft.trim() });
        toast.success(`${holding.name} saved`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  return (
    <li className="flex flex-col gap-1 rounded-[8px] bg-(--surface-150) px-2 py-1.5">
      <div className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm text-(--text)">{holding.name}</span>
          {holding.ticker && (
            <span className="truncate text-xs text-(--text-muted)">{holding.ticker}</span>
          )}
        </div>
        <span className="shrink-0 text-xs text-(--text-muted)">{holding.currency}</span>
        <div className="w-28 shrink-0">
          <TextInput
            value={draft}
            onChange={(v) => {
              setDraft(v);
              setError(undefined);
            }}
            onKeyDown={(e) => e.key === "Enter" && save()}
            placeholder="Value"
            disabled={isPending}
          />
        </div>
        <button
          type="button"
          onClick={save}
          aria-label={`Save ${holding.name}'s value`}
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text) ${dirty ? "" : "invisible"}`}
        >
          <CheckIcon size={16} />
        </button>
      </div>
      {error && <p className="pl-1 text-xs text-red-500">{error}</p>}
    </li>
  );
}

interface PortfolioAccountsProps {
  accounts: PortfolioAccount[];
  month: string;
}

export function PortfolioAccounts({ accounts, month }: PortfolioAccountsProps) {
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

  function handleAddSubmit() {
    if (!addingTo || !name.trim() || !currency) return;
    startTransition(async () => {
      try {
        await createHolding(addingTo.id, { name, currency, ticker });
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
        No accounts with holdings yet. On Savings, add a source or edit one and pick "Account with
        holdings" as its kind.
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
              style={{ borderLeft: `4px solid ${color}` }}
              className="flex flex-col gap-2 rounded-[12px] bg-(--surface-100) surface-blur p-3"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-sm font-medium text-(--text)">{account.name}</span>
                <span className="shrink-0 text-sm font-semibold text-(--text)">
                  {account.value === null
                    ? `${account.currency} —`
                    : `${account.currency} ${formatAmount(account.value)}`}
                </span>
              </div>
              {account.holdings.length === 0 ? (
                <p className="text-xs text-(--text-muted)">No holdings yet.</p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {account.holdings.map((holding) => (
                    <HoldingRow
                      // Reset the input when the month or the saved value changes.
                      key={`${holding.id}:${month}:${holding.value}`}
                      holding={holding}
                      month={month}
                    />
                  ))}
                </ul>
              )}
              <button
                type="button"
                onClick={() => openAdd(account)}
                className="flex items-center gap-1 self-start h-7 px-3 rounded-[8px] text-xs font-medium text-(--text-secondary) bg-(--surface-150) hover:bg-(--surface-200) transition-colors"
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
    </>
  );
}
