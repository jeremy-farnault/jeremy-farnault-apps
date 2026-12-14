"use client";

import { CardActionButton, CardActions, ConfirmDialog } from "@jf/ui";
import { TrashIcon } from "@phosphor-icons/react";
import { useState } from "react";
import type { CardEntry } from "./entry-card";

type Props = {
  entry: CardEntry;
  menuVisible?: boolean;
  onDelete: () => void;
};

export function EntryActionsMenu({ entry, menuVisible, onDelete }: Props) {
  const [deleteOpen, setDeleteOpen] = useState(false);
  const shouldMount = deleteOpen || (menuVisible ?? true);

  return (
    <>
      {shouldMount && (
        <CardActions pinned={deleteOpen}>
          <CardActionButton
            label="Delete entry"
            tooltip="Delete"
            icon={<TrashIcon size={14} />}
            onClick={() => setDeleteOpen(true)}
          />
        </CardActions>
      )}

      <ConfirmDialog
        isOpen={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete entry"
        paragraph={`Permanently delete "${entry.title}"? This cannot be undone.`}
        onConfirm={async () => onDelete()}
      />
    </>
  );
}
