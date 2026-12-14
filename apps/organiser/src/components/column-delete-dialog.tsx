"use client";

import { ConfirmDialog, Select, SelectItem } from "@jf/ui";
import { useState } from "react";

export type DeleteColumnMode =
  | { mode: "delete-cards" }
  | { mode: "move-cards"; targetColumnId: string };

export function ColumnDeleteDialog({
  columnName,
  cardCount,
  otherColumns,
  isOpen,
  onClose,
  onDelete,
}: {
  columnName: string;
  cardCount: number;
  otherColumns: { id: string; name: string }[];
  isOpen: boolean;
  onClose: () => void;
  onDelete: (mode: DeleteColumnMode) => Promise<void>;
}) {
  const [choice, setChoice] = useState<"move" | "delete">("move");
  const [targetId, setTargetId] = useState<string>(otherColumns[0]?.id ?? "");

  const hasCards = cardCount > 0;

  async function handleDelete() {
    const payload: DeleteColumnMode =
      !hasCards || choice === "delete"
        ? { mode: "delete-cards" }
        : { mode: "move-cards", targetColumnId: targetId };
    if (payload.mode === "move-cards" && !payload.targetColumnId) {
      throw new Error("Choose a column");
    }
    await onDelete(payload);
  }

  return (
    <ConfirmDialog
      isOpen={isOpen}
      onClose={onClose}
      title={`Delete “${columnName}”?`}
      {...(hasCards ? {} : { paragraph: "This column is empty and will be removed." })}
      content={
        hasCards ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-(--text-secondary)">
              This column has {cardCount} {cardCount === 1 ? "card" : "cards"}. Choose what happens
              to them.
            </p>
            <label className="flex items-center gap-2 text-sm text-(--text)">
              <input
                type="radio"
                name="delete-mode"
                checked={choice === "move"}
                onChange={() => setChoice("move")}
              />
              Move cards to another column
            </label>
            {choice === "move" && (
              <Select value={targetId} onValueChange={setTargetId} placeholder="Choose a column">
                {otherColumns.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </Select>
            )}
            <label className="flex items-center gap-2 text-sm text-(--text)">
              <input
                type="radio"
                name="delete-mode"
                checked={choice === "delete"}
                onChange={() => setChoice("delete")}
              />
              Delete the cards too
            </label>
          </div>
        ) : null
      }
      confirmLabel="Delete column"
      disabled={hasCards && choice === "move" && !targetId}
      onConfirm={handleDelete}
    />
  );
}
