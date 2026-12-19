"use client";

import { addIncomeEntries, createIncomeSource } from "@/lib/actions";
import { CURRENCIES } from "@/lib/constants";
import type { IncomeSourceRow } from "@/lib/queries";
import { unwrap } from "@jf/auth/action";
import { ActionModal, FloatingActions, Select, SelectItem, TextInput } from "@jf/ui";
import { HandCoinsIcon, PlusCircleIcon } from "@phosphor-icons/react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { SourceLogFields, useSourceLogForm } from "./source-log-form";

interface IncomeCtaProps {
  viewedMonth: string;
  sources: IncomeSourceRow[];
}

export function IncomeCta({ viewedMonth, sources }: IncomeCtaProps) {
  // Add source modal state
  const [addSourceOpen, setAddSourceOpen] = useState(false);
  const [name, setName] = useState("");
  const [sourceCurrency, setSourceCurrency] = useState("");
  const [isAddSourcePending, startAddSourceTransition] = useTransition();

  // Bulk log modal state
  const [bulkOpen, setBulkOpen] = useState(false);
  const logForm = useSourceLogForm({
    month: viewedMonth,
    valueError: (value) =>
      !value.trim() || Number.isNaN(Number(value)) ? "Enter a valid number" : undefined,
    save: addIncomeEntries,
    onDone: handleBulkClose,
  });

  // Add source handlers
  function handleAddSourceClose() {
    setAddSourceOpen(false);
    setName("");
    setSourceCurrency("");
  }

  function handleAddSourceSubmit() {
    if (!name.trim() || !sourceCurrency.trim()) return;
    startAddSourceTransition(async () => {
      try {
        await unwrap(createIncomeSource({ name, currency: sourceCurrency }));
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

  const logSources = sources.map((s) => ({ id: s.id, label: s.name, currency: s.currency }));

  return (
    <>
      <FloatingActions
        secondary={{
          icon: <PlusCircleIcon size={22} />,
          label: "Add income source",
          onClick: () => setAddSourceOpen(true),
        }}
        primary={{
          icon: <HandCoinsIcon size={22} />,
          label: "Log income",
          onClick: handleBulkOpen,
        }}
      />

      <ActionModal
        isOpen={addSourceOpen}
        onClose={handleAddSourceClose}
        size="small"
        title="Add source"
        content={
          <div className="flex flex-col gap-3">
            <TextInput value={name} onChange={setName} placeholder="Name" />
            <Select value={sourceCurrency} onValueChange={setSourceCurrency} placeholder="Currency">
              {CURRENCIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </Select>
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
        title="Log income"
        content={<SourceLogFields form={logForm} sources={logSources} />}
        primaryButton={{ label: "Save", loading: logForm.isPending, onClick: logForm.submit }}
        secondaryButton={{ label: "Cancel", onClick: handleBulkClose }}
        closeOnBackdropClick={false}
        closeOnEscapeKeyDown={!logForm.isPending}
      />
    </>
  );
}
