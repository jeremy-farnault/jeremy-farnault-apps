"use client";

import { CategoryModal } from "@/components/category-modal";
import { LocationSearchModal, type SelectedLocation } from "@/components/location-search-modal";
import { SpotFormModal } from "@/components/spot-form-modal";
import type { CategoryRow } from "@/lib/queries";
import { FloatingActions } from "@jf/ui";
import { MapPinIcon, PlusCircleIcon } from "@phosphor-icons/react";
import { useState } from "react";

interface MapCtaProps {
  categories: CategoryRow[];
  onLocationSelected: (location: SelectedLocation) => void;
  onSpotFormClosed: () => void;
}

export function MapCta({ categories, onLocationSelected, onSpotFormClosed }: MapCtaProps) {
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [locationSearchOpen, setLocationSearchOpen] = useState(false);
  const [spotFormOpen, setSpotFormOpen] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState<SelectedLocation | null>(null);

  function handleLocationSelect(location: SelectedLocation) {
    setSelectedLocation(location);
    setLocationSearchOpen(false);
    setSpotFormOpen(true);
    onLocationSelected(location);
  }

  function handleSpotFormClose() {
    setSpotFormOpen(false);
    setSelectedLocation(null);
    onSpotFormClosed();
  }

  return (
    <>
      <FloatingActions
        className="absolute z-[3000]"
        secondary={{
          icon: <PlusCircleIcon size={22} />,
          label: "Add category",
          onClick: () => setCategoryModalOpen(true),
        }}
        primary={{
          icon: <MapPinIcon size={22} />,
          label: "Add spot",
          onClick: () => setLocationSearchOpen(true),
        }}
      />

      <CategoryModal
        isOpen={categoryModalOpen}
        onClose={() => setCategoryModalOpen(false)}
        categories={categories}
      />

      <LocationSearchModal
        isOpen={locationSearchOpen}
        onClose={() => setLocationSearchOpen(false)}
        onSelect={handleLocationSelect}
      />

      <SpotFormModal
        isOpen={spotFormOpen}
        onClose={handleSpotFormClose}
        location={selectedLocation}
        categories={categories}
      />
    </>
  );
}
