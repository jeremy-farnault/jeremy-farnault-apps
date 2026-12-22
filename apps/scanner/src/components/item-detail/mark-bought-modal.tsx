"use client";

import { NativeSelect } from "@/components/native-select";
import { storeLabel } from "@/lib/format";
import { minorDigits, toMinorUnits } from "@/lib/price-reader/money";
import type { ItemSummary } from "@/lib/summary";
import { ActionModal, TextInput } from "@jf/ui";
import { useEffect, useState } from "react";

/**
 * Records a purchase: what was paid (pre-filled with the current lowest price, in that
 * store's currency), where, and when (today by default).
 */
export function MarkBoughtModal({
  isOpen,
  onClose,
  name,
  lowest,
  currencies,
  shops,
  onSave,
}: {
  isOpen: boolean;
  onClose: () => void;
  name: string;
  lowest: ItemSummary["lowest"];
  currencies: string[];
  shops: string[];
  onSave: (input: {
    price: number;
    currency: string;
    store: string;
    date: string;
  }) => Promise<void>;
}) {
  const today = () => new Date().toLocaleDateString("sv-SE");
  const [price, setPrice] = useState("");
  const [currency, setCurrency] = useState(currencies[0] ?? "SEK");
  const [store, setStore] = useState("");
  const [date, setDate] = useState(today());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Pre-fill from the cheapest link each time the dialog opens.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only on open.
  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setDate(today());
    if (lowest) {
      const digits = minorDigits(lowest.current.currency);
      setPrice((lowest.current.price / 10 ** digits).toFixed(digits));
      setCurrency(lowest.current.currency);
      setStore(
        `${storeLabel(lowest.store, lowest.url)}${lowest.region ? ` · ${lowest.region}` : ""}`
      );
    } else {
      setPrice("");
      setStore(shops[0] ?? "");
    }
  }, [isOpen]);

  async function save() {
    const minor = toMinorUnits(price, currency);
    if (minor === null) {
      setError("Enter the price you paid.");
      return;
    }
    if (!store.trim()) {
      setError("Say where you bought it.");
      return;
    }
    setSaving(true);
    try {
      await onSave({ price: minor, currency, store, date });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally {
      setSaving(false);
    }
  }

  const field =
    "rounded-control bg-(--surface-sunken) px-2 py-2 text-sm text-(--text) outline-none";

  return (
    <ActionModal
      isOpen={isOpen}
      onClose={onClose}
      title={`Bought ${name}?`}
      paragraph="It moves to your Bought page and stops being checked."
      size="small"
      content={
        <div className="flex flex-col gap-3">
          <div className="flex gap-2">
            <div className="flex-1">
              <TextInput value={price} onChange={setPrice} placeholder="Price paid" />
            </div>
            <NativeSelect
              value={currency}
              onChange={setCurrency}
              aria-label="Currency"
              className="py-2 text-(--text)"
            >
              {currencies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </NativeSelect>
          </div>
          <TextInput value={store} onChange={setStore} placeholder="Where" />
          {shops.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {shops.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStore(s)}
                  className="rounded-full bg-(--surface-sunken) px-2.5 py-1 text-xs text-(--text-secondary) hover:text-(--text)"
                >
                  {s}
                </button>
              ))}
            </div>
          )}
          <label className="flex items-center justify-between gap-3 text-sm text-(--text-secondary)">
            <span>Date</span>
            <input
              type="date"
              value={date}
              max={today()}
              onChange={(e) => setDate(e.target.value)}
              className={field}
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-(--red-500)">
              {error}
            </p>
          )}
        </div>
      }
      primaryButton={{ label: "Mark as bought", onClick: () => void save(), loading: saving }}
      secondaryButton={{ label: "Cancel", onClick: onClose }}
    />
  );
}
