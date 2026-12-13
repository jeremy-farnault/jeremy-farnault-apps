"use client";

import { deleteClasserAction, restoreClasserAction } from "@/lib/actions";
import { errorMessage, unwrap } from "@jf/auth/action";
import { ActionModal, Grid } from "@jf/ui";
import { ArchiveIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { toast } from "sonner";
import { ArchivedClasserCard } from "./archived-classer-card";
import { Breadcrumb } from "./breadcrumb";
import type { ClasserCardData } from "./classer-card";

type Props = {
  classers: ClasserCardData[];
};

export function ArchivedClassersGrid({ classers: initialClassers }: Props) {
  const [localClassers, setLocalClassers] = useState<ClasserCardData[]>(initialClassers);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  function remove(id: string) {
    setLocalClassers((prev) => prev.filter((c) => c.id !== id));
  }

  async function handleRestore(id: string) {
    try {
      await unwrap(restoreClasserAction(id));
      remove(id);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteTargetId) return;
    setIsDeleting(true);
    const id = deleteTargetId;
    remove(id);
    try {
      await unwrap(deleteClasserAction(id));
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDeleteTargetId(null);
      setIsDeleting(false);
    }
  }

  return (
    <div className="w-full px-4 pt-6 pb-24">
      <Breadcrumb crumbs={[{ label: "Archived" }]} />

      {localClassers.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-24 text-center text-(--text-muted)">
          <ArchiveIcon size={40} weight="thin" />
          <p className="text-sm">No archived classers.</p>
        </div>
      ) : (
        <Grid>
          {localClassers.map((c) => (
            <ArchivedClasserCard
              key={c.id}
              classer={c}
              onRestore={handleRestore}
              onDelete={setDeleteTargetId}
            />
          ))}
        </Grid>
      )}

      <ActionModal
        isOpen={deleteTargetId !== null}
        onClose={() => setDeleteTargetId(null)}
        size="small"
        title="Delete classer"
        paragraph="This will permanently delete the classer and all its items. This cannot be undone."
        primaryButton={{ label: "Delete", loading: isDeleting, onClick: handleDeleteConfirm }}
        secondaryButton={{ label: "Cancel", onClick: () => setDeleteTargetId(null) }}
      />
    </div>
  );
}
