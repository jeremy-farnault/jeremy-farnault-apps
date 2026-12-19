"use client";

import { createSpendingCategory } from "@/lib/actions";
import { SPENDING_CATEGORIES } from "@/lib/constants";
import type { SpendingCategoryRow } from "@/lib/queries";
import { unwrap } from "@jf/auth/action";
import { ActionModal, FloatingActions, TextInput } from "@jf/ui";
import { PlusCircleIcon, ReceiptIcon } from "@phosphor-icons/react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { SpendingLogFields, useSpendingLogForm } from "./spending-log-form";

interface SpendingCtaProps {
  viewedMonth: string;
  homeCurrency: string;
  customCategories: SpendingCategoryRow[];
}

export function SpendingCta({ viewedMonth, homeCurrency, customCategories }: SpendingCtaProps) {
  const [open, setOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);

  const [addCategoryOpen, setAddCategoryOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [isAddCategoryPending, startAddCategoryTransition] = useTransition();

  const allCategories = [...SPENDING_CATEGORIES, ...customCategories.map((c) => c.name)].sort(
    (a, b) => a.localeCompare(b)
  );

  const logForm = useSpendingLogForm({
    month: viewedMonth,
    homeCurrency,
    categories: allCategories,
    onDone: handleClose,
  });

  function handleAddCategoryClose() {
    setAddCategoryOpen(false);
    setNewCategoryName("");
  }

  function handleAddCategorySubmit() {
    if (!newCategoryName.trim()) return;
    startAddCategoryTransition(async () => {
      try {
        await unwrap(createSpendingCategory({ name: newCategoryName }));
        toast.success("Category added");
        handleAddCategoryClose();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  function handleOpen() {
    setOpen(true);
  }

  // Cancel and the close button: with rows in the modal, ask before throwing them away.
  function requestClose() {
    if (logForm.isPending) return;
    if (logForm.rows.length > 0) setDiscardOpen(true);
    else handleClose();
  }

  function handleDiscard() {
    setDiscardOpen(false);
    handleClose();
  }

  function handleClose() {
    setOpen(false);
    logForm.reset();
  }

  return (
    <>
      <FloatingActions
        secondary={{
          icon: <PlusCircleIcon size={22} />,
          label: "Add spending category",
          onClick: () => setAddCategoryOpen(true),
        }}
        primary={{ icon: <ReceiptIcon size={22} />, label: "Log spending", onClick: handleOpen }}
      />

      <ActionModal
        isOpen={addCategoryOpen}
        onClose={handleAddCategoryClose}
        size="small"
        title="Add category"
        content={
          <TextInput value={newCategoryName} onChange={setNewCategoryName} placeholder="Name" />
        }
        primaryButton={{
          label: "Add",
          loading: isAddCategoryPending,
          onClick: handleAddCategorySubmit,
        }}
        secondaryButton={{ label: "Cancel", onClick: handleAddCategoryClose }}
        closeOnBackdropClick={!isAddCategoryPending}
        closeOnEscapeKeyDown={!isAddCategoryPending}
      />

      <ActionModal
        isOpen={open}
        onClose={requestClose}
        size="large"
        title="Log spending"
        content={<SpendingLogFields form={logForm} />}
        primaryButton={{ label: "Save", loading: logForm.isPending, onClick: logForm.submit }}
        secondaryButton={{ label: "Cancel", onClick: requestClose }}
        closeOnBackdropClick={false}
        closeOnEscapeKeyDown={false}
      />

      <ActionModal
        isOpen={discardOpen}
        onClose={() => setDiscardOpen(false)}
        size="small"
        title={`Discard ${logForm.rows.length} ${logForm.rows.length === 1 ? "row" : "rows"}?`}
        paragraph="They haven't been saved."
        // Keep is the primary button, the one Enter presses: a reflex Enter keeps the rows.
        primaryButton={{ label: "Keep rows", onClick: () => setDiscardOpen(false) }}
        secondaryButton={{ label: "Discard", onClick: handleDiscard }}
      />
    </>
  );
}
