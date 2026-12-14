"use client";

import { CardActionButton, CardActions, ConfirmDialog } from "@jf/ui";
import { ArchiveIcon, PencilSimpleIcon } from "@phosphor-icons/react";
import { useState } from "react";
import type { ClasserCardData } from "./classer-card";

type Props = {
  classer: ClasserCardData;
  menuVisible?: boolean;
  onEdit: () => void;
  onArchive: () => void;
};

export function ClasserActionsMenu({ classer, menuVisible, onEdit, onArchive }: Props) {
  const [archiveOpen, setArchiveOpen] = useState(false);
  const shouldMount = archiveOpen || (menuVisible ?? true);

  return (
    <>
      {shouldMount && (
        <CardActions pinned={archiveOpen}>
          <div className="flex flex-col gap-1">
            <CardActionButton
              label="Edit classer"
              tooltip="Edit"
              icon={<PencilSimpleIcon size={14} />}
              onClick={onEdit}
            />
            <CardActionButton
              label="Archive classer"
              tooltip="Archive"
              icon={<ArchiveIcon size={14} />}
              onClick={() => setArchiveOpen(true)}
            />
          </div>
        </CardActions>
      )}

      <ConfirmDialog
        isOpen={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        title="Archive classer"
        paragraph={`Archive "${classer.name}"? It will be hidden from your list and can be restored later.`}
        confirmLabel="Archive"
        destructive={false}
        onConfirm={async () => onArchive()}
      />
    </>
  );
}
