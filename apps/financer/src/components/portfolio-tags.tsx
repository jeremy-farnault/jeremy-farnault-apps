"use client";

import { type TagOwner, setTags } from "@/lib/actions";
import {
  ASSET_CLASSES,
  ASSET_CLASS_LABELS,
  type AssetClass,
  REGIONS,
  REGION_LABELS,
  type Region,
  type Tags,
  UNTAGGED,
  UNTAGGED_LABEL,
} from "@/lib/portfolio-lists";
import { ActionModal, Select, SelectItem } from "@jf/ui";
import { useState, useTransition } from "react";
import { toast } from "sonner";

export function assetClassLabel(bucket: string): string {
  return ASSET_CLASS_LABELS[bucket as AssetClass] ?? UNTAGGED_LABEL;
}

export function regionLabel(bucket: string): string {
  return REGION_LABELS[bucket as Region] ?? UNTAGGED_LABEL;
}

/** A holding's or an asset's tags as chips; tapping them opens the tag modal. */
export function TagChips({
  name,
  tags,
  onEdit,
}: {
  name: string;
  tags: Tags;
  onEdit: () => void;
}) {
  const chip = "rounded-full px-2 py-0.5 text-[11px]";
  const set = `${chip} bg-(--surface-200) text-(--text-secondary)`;
  const missing = `${chip} border border-dashed border-(--border) text-(--text-muted)`;
  return (
    <button
      type="button"
      onClick={onEdit}
      aria-label={`Tag ${name}`}
      className="flex flex-wrap items-center gap-1 self-start rounded-full hover:opacity-80"
    >
      <span className={tags.assetClass ? set : missing}>
        {tags.assetClass ? assetClassLabel(tags.assetClass) : "+ Asset class"}
      </span>
      <span className={tags.region ? set : missing}>
        {tags.region ? regionLabel(tags.region) : "+ Region"}
      </span>
    </button>
  );
}

/** What the tag modal is open for. */
export type TagTarget = { owner: TagOwner; name: string; tags: Tags };

/** Sets one asset class and one region on a holding or a single-value asset. */
export function TagModal({ target, onClose }: { target: TagTarget | null; onClose: () => void }) {
  const [assetClass, setAssetClass] = useState(UNTAGGED);
  const [region, setRegion] = useState(UNTAGGED);
  const [openFor, setOpenFor] = useState<TagTarget | null>(null);
  const [isPending, startTransition] = useTransition();

  // Start from the target's tags each time the modal opens for one.
  if (target !== openFor) {
    setOpenFor(target);
    setAssetClass(target?.tags.assetClass ?? UNTAGGED);
    setRegion(target?.tags.region ?? UNTAGGED);
  }

  function handleSubmit() {
    if (!target) return;
    startTransition(async () => {
      try {
        await setTags(target.owner, {
          assetClass: assetClass === UNTAGGED ? null : assetClass,
          region: region === UNTAGGED ? null : region,
        });
        toast.success(`${target.name} tagged`);
        onClose();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  return (
    <ActionModal
      isOpen={!!target}
      onClose={onClose}
      size="small"
      title="Tags"
      content={
        <div className="flex flex-col gap-3">
          <p className="text-sm text-(--text-muted)">{target?.name}</p>
          <p className="text-xs font-medium text-(--text-secondary)">Asset class</p>
          <Select value={assetClass} onValueChange={setAssetClass}>
            <SelectItem value={UNTAGGED}>{UNTAGGED_LABEL}</SelectItem>
            {ASSET_CLASSES.map((c) => (
              <SelectItem key={c} value={c}>
                {ASSET_CLASS_LABELS[c]}
              </SelectItem>
            ))}
          </Select>
          <p className="text-xs font-medium text-(--text-secondary)">Region</p>
          <Select value={region} onValueChange={setRegion}>
            <SelectItem value={UNTAGGED}>{UNTAGGED_LABEL}</SelectItem>
            {REGIONS.map((r) => (
              <SelectItem key={r} value={r}>
                {REGION_LABELS[r]}
              </SelectItem>
            ))}
          </Select>
        </div>
      }
      primaryButton={{ label: "Save", loading: isPending, onClick: handleSubmit }}
      secondaryButton={{ label: "Cancel", onClick: onClose }}
      closeOnBackdropClick={!isPending}
      closeOnEscapeKeyDown={!isPending}
    />
  );
}
