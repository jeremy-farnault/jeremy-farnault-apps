"use client";

import { useReverseGeocode } from "@/hooks/use-reverse-geocode";
import { generatePresignedUploadUrlAction, updateSpot } from "@/lib/actions";
import { CATEGORY_ICONS } from "@/lib/constants";
import type { CategoryRow, SpotRow } from "@/lib/queries";
import { unwrap } from "@jf/auth/action";
import {
  ActionModal,
  IMAGE_ACCEPT,
  Select,
  SelectItem,
  Skeleton,
  TextInput,
  Textarea,
  useImageField,
} from "@jf/ui";
import { useState } from "react";
import { toast } from "sonner";
import { LocationSearchModal, type SelectedLocation } from "./location-search-modal";

interface SpotDetailModalProps {
  spot: SpotRow | null;
  categories: CategoryRow[];
  onClose: () => void;
}

export function SpotDetailModal({ spot, categories, onClose }: SpotDetailModalProps) {
  const IconComp = spot?.category ? CATEGORY_ICONS[spot.category.icon] : undefined;
  const { address, loading: addressLoading } = useReverseGeocode(spot?.lat, spot?.lng);

  const [isEditing, setIsEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [locationSearchOpen, setLocationSearchOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    name: "",
    categoryId: "",
    description: "",
    lat: 0,
    lng: 0,
  });
  const image = useImageField();

  const { address: editAddress, loading: editAddressLoading } = useReverseGeocode(
    isEditing ? editForm.lat : null,
    isEditing ? editForm.lng : null
  );

  function handleEnterEdit() {
    if (!spot) return;
    setEditForm({
      name: spot.name,
      categoryId: spot.category?.id ?? "",
      description: spot.description ?? "",
      lat: spot.lat,
      lng: spot.lng,
    });
    image.reset(spot.photoKey && spot.photoUrl ? { key: spot.photoKey, url: spot.photoUrl } : null);
    setIsEditing(true);
  }

  function handleCancelEdit() {
    setIsEditing(false);
  }

  function handleLocationSelect(loc: SelectedLocation) {
    setEditForm((f) => ({ ...f, lat: loc.lat, lng: loc.lng }));
    setLocationSearchOpen(false);
  }

  async function handleSave() {
    if (!spot) return;
    if (!editForm.name.trim()) {
      toast.error("Name is required");
      return;
    }
    setSubmitting(true);
    try {
      const { imageKey: photoKey } = await image.resolve((request) =>
        unwrap(generatePresignedUploadUrlAction(request))
      );
      await unwrap(
        updateSpot({
          id: spot.id,
          name: editForm.name,
          lat: editForm.lat,
          lng: editForm.lng,
          categoryId: editForm.categoryId || null,
          description: editForm.description.trim() || null,
          photoKey,
        })
      );
      toast.success("Spot updated");
      setIsEditing(false);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  }

  const viewContent = spot && (
    <div className="flex flex-col gap-3">
      {spot.photoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={spot.photoUrl}
          alt={spot.name}
          className="h-40 w-full rounded-card object-cover"
        />
      )}
      {spot.category && (
        <div className="flex items-center gap-2">
          <span
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-control"
            style={{ backgroundColor: spot.category.color }}
          >
            {IconComp && <IconComp size={14} className="text-(--text-on-strong-hue)" />}
          </span>
          <span className="text-sm text-(--text-secondary)">{spot.category.name}</span>
        </div>
      )}
      {spot.description && <p className="text-sm text-(--text-secondary)">{spot.description}</p>}
      <div className="flex flex-col gap-1">
        {addressLoading && <Skeleton height={12} className="rounded" />}
        {address && <p className="text-xs text-(--text-muted)">{address}</p>}
        <p className="font-mono text-xs text-(--text-subtle)">
          {spot.lat.toFixed(5)}, {spot.lng.toFixed(5)}
        </p>
      </div>
    </div>
  );

  const editContent = (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium text-(--text-secondary)">Photo</span>
        {image.previewUrl ? (
          <div className="relative w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={image.previewUrl}
              alt="Preview"
              className="h-40 w-full rounded-card object-cover"
            />
            <button
              type="button"
              onClick={image.remove}
              // dark-mode-fixed: a scrim chip over the photo, in both modes.
              className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70"
              aria-label="Remove photo"
            >
              ×
            </button>
          </div>
        ) : (
          <input
            key={image.inputKey}
            type="file"
            accept={IMAGE_ACCEPT}
            onChange={image.pick}
            className="text-sm text-(--text-secondary) file:mr-3 file:cursor-pointer file:rounded-control file:border-0 file:bg-(--surface-150) file:px-3 file:py-1.5 file:text-sm file:text-(--text) hover:file:bg-(--surface-200)"
          />
        )}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="edit-name" className="text-sm font-medium text-(--text-secondary)">
          Name
        </label>
        <TextInput
          id="edit-name"
          value={editForm.name}
          onChange={(v) => setEditForm((f) => ({ ...f, name: v }))}
          placeholder="Spot name"
          disabled={submitting}
        />
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium text-(--text-secondary)">Category</span>
        <Select
          value={editForm.categoryId}
          onValueChange={(v) => setEditForm((f) => ({ ...f, categoryId: v }))}
          disabled={submitting}
          placeholder="No category"
        >
          {categories.map((cat) => (
            <SelectItem key={cat.id} value={cat.id}>
              {cat.name}
            </SelectItem>
          ))}
        </Select>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="edit-description" className="text-sm font-medium text-(--text-secondary)">
          Description
        </label>
        <Textarea
          id="edit-description"
          value={editForm.description}
          onChange={(v) => setEditForm((f) => ({ ...f, description: v }))}
          placeholder="A note about this spot (optional)"
          disabled={submitting}
        />
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium text-(--text-secondary)">Location</span>
        <button
          type="button"
          onClick={() => setLocationSearchOpen(true)}
          disabled={submitting}
          className="flex h-10 items-center justify-center rounded-control border border-(--border) text-sm text-(--text-secondary) hover:bg-(--surface-150) disabled:cursor-not-allowed disabled:opacity-50"
        >
          Change location
        </button>
        <div className="flex flex-col gap-1 mt-1">
          {editAddressLoading && <Skeleton height={12} className="rounded" />}
          {editAddress && <p className="text-xs text-(--text-muted)">{editAddress}</p>}
          <p className="font-mono text-xs text-(--text-subtle)">
            {editForm.lat.toFixed(5)}, {editForm.lng.toFixed(5)}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <ActionModal
        isOpen={!!spot}
        onClose={isEditing ? handleCancelEdit : onClose}
        size={isEditing ? "large" : "small"}
        title={isEditing ? "Edit Spot" : (spot?.name ?? "")}
        closeOnBackdropClick={!isEditing}
        content={isEditing ? editContent : viewContent}
        primaryButton={
          isEditing
            ? { label: "Save", loading: submitting, onClick: handleSave }
            : { label: "Edit", onClick: handleEnterEdit }
        }
        secondaryButton={
          isEditing
            ? { label: "Cancel", onClick: handleCancelEdit }
            : { label: "Close", onClick: onClose }
        }
      />

      <LocationSearchModal
        isOpen={locationSearchOpen}
        onClose={() => setLocationSearchOpen(false)}
        onSelect={handleLocationSelect}
      />
    </>
  );
}
