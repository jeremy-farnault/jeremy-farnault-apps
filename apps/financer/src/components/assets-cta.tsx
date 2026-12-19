"use client";

import { addAssetEntries, createAssetSource } from "@/lib/actions";
import { ASSET_KINDS, ASSET_KIND_LABELS, type AssetKind, isAssetKind } from "@/lib/asset-kinds";
import { CURRENCIES } from "@/lib/constants";
import type { AssetSourceRow } from "@/lib/queries";
import { unwrap } from "@jf/auth/action";
import { ActionModal, FloatingActions, Select, SelectItem, Switch, TextInput } from "@jf/ui";
import { PlusCircleIcon, VaultIcon } from "@phosphor-icons/react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { SourceLogFields, useSourceLogForm } from "./source-log-form";

interface AssetsCtaProps {
  viewedMonth: string;
  sources: AssetSourceRow[];
}

export function AssetsCta({ viewedMonth, sources }: AssetsCtaProps) {
  // Add source modal state
  const [addSourceOpen, setAddSourceOpen] = useState(false);
  const [name, setName] = useState("");
  const [sourceCurrency, setSourceCurrency] = useState("");
  const [kind, setKind] = useState<AssetKind>("asset");
  const [investable, setInvestable] = useState(true);
  const [isAddSourcePending, startAddSourceTransition] = useTransition();

  // Bulk log modal state
  const [bulkOpen, setBulkOpen] = useState(false);
  const logForm = useSourceLogForm({
    month: viewedMonth,
    valueError: (value) =>
      !value.trim() || Number.isNaN(Number(value)) || Number(value) < 0
        ? "Enter a valid amount"
        : undefined,
    save: addAssetEntries,
    onDone: handleBulkClose,
  });

  // Add source handlers
  function handleAddSourceClose() {
    setAddSourceOpen(false);
    setName("");
    setSourceCurrency("");
    setKind("asset");
    setInvestable(true);
  }

  function handleAddSourceSubmit() {
    if (!name.trim() || !sourceCurrency.trim()) return;
    startAddSourceTransition(async () => {
      try {
        await unwrap(createAssetSource({ name, currency: sourceCurrency, kind, investable }));
        toast.success("Source added");
        handleAddSourceClose();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  // Bulk log handlers
  function handleBulkOpen() {
    setBulkOpen(true);
  }

  function handleBulkClose() {
    setBulkOpen(false);
    logForm.reset();
  }

  // An account with holdings takes its value from them, on the Portfolio tab.
  const logSources = sources
    .filter((s) => s.kind !== "holdings")
    .map((s) => ({
      id: s.id,
      label: s.kind === "debt" ? `${s.name} (owed)` : s.name,
      currency: s.currency,
    }));

  return (
    <>
      <FloatingActions
        secondary={{
          icon: <PlusCircleIcon size={22} />,
          label: "Add asset source",
          onClick: () => setAddSourceOpen(true),
        }}
        primary={{ icon: <VaultIcon size={22} />, label: "Log assets", onClick: handleBulkOpen }}
      />

      <ActionModal
        isOpen={addSourceOpen}
        onClose={handleAddSourceClose}
        size="small"
        title="Add source"
        content={
          <div className="flex flex-col gap-3">
            <TextInput value={name} onChange={setName} placeholder="Name" />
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
            {kind === "debt" && (
              <p className="text-xs text-(--text-muted)">
                Log what you owe as a positive amount. It counts against your net worth.
              </p>
            )}
            {kind === "holdings" && (
              <p className="text-xs text-(--text-muted)">
                A broker account: its value is the sum of its holdings, entered on the Portfolio
                tab.
              </p>
            )}
            <Select value={sourceCurrency} onValueChange={setSourceCurrency} placeholder="Currency">
              {CURRENCIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </Select>
            {kind !== "debt" && (
              <Switch
                checked={investable}
                onCheckedChange={setInvestable}
                label="Investable (counts in the Portfolio tab's investable picture)"
              />
            )}
          </div>
        }
        primaryButton={{
          label: "Add",
          loading: isAddSourcePending,
          onClick: handleAddSourceSubmit,
        }}
        secondaryButton={{ label: "Cancel", onClick: handleAddSourceClose }}
        closeOnBackdropClick={!isAddSourcePending}
        closeOnEscapeKeyDown={!isAddSourcePending}
      />

      <ActionModal
        isOpen={bulkOpen}
        onClose={handleBulkClose}
        size="large"
        title="Log assets"
        content={<SourceLogFields form={logForm} sources={logSources} />}
        primaryButton={{ label: "Save", loading: logForm.isPending, onClick: logForm.submit }}
        secondaryButton={{ label: "Cancel", onClick: handleBulkClose }}
        closeOnBackdropClick={false}
        closeOnEscapeKeyDown={!logForm.isPending}
      />
    </>
  );
}
