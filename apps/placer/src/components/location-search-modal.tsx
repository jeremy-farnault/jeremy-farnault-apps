"use client";

import { type NominatimResult, usePlaceSearch } from "@/hooks/use-place-search";
import { formatAddress } from "@/lib/format-address";
import { ActionModal, TextInput, Tooltip } from "@jf/ui";
import { useEffect, useState } from "react";

export type SelectedLocation = {
  lat: number;
  lng: number;
  label: string;
};

interface LocationSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (location: SelectedLocation) => void;
}

export function LocationSearchModal({ isOpen, onClose, onSelect }: LocationSearchModalProps) {
  const [query, setQuery] = useState("");
  const { results, loading: isLoading, searched, search, clear } = usePlaceSearch();

  useEffect(() => {
    if (!isOpen) {
      setQuery("");
      clear();
    }
  }, [isOpen, clear]);

  function handleSelect(result: NominatimResult) {
    onSelect({
      lat: Number.parseFloat(result.lat),
      lng: Number.parseFloat(result.lon),
      label: result.display_name,
    });
  }

  // Results show for the query they answer; Enter searches (no search-as-you-type on OSM).
  const current = searched !== null && searched === query.trim();
  const showNoResults = !isLoading && current && results.length === 0;

  return (
    <ActionModal
      isOpen={isOpen}
      onClose={onClose}
      size="large"
      title="Find location"
      content={
        <div className="flex flex-col gap-3">
          <TextInput
            value={query}
            onChange={setQuery}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              search(query);
            }}
            placeholder="Search for an address, then press Enter"
            autoFocus
          />
          {isLoading && <p className="text-xs text-(--text-muted)">Searching…</p>}
          {showNoResults && <p className="text-xs text-(--text-muted)">No results found.</p>}
          {current && results.length > 0 && (
            <ul className="flex flex-col gap-0.5">
              {results.map((r) => {
                const short = r.address ? formatAddress(r.address) : r.display_name;
                return (
                  <li key={r.place_id}>
                    <Tooltip content={r.display_name} side="top">
                      <button
                        type="button"
                        onClick={() => handleSelect(r)}
                        className="w-full rounded-control px-3 py-2 text-left text-sm text-(--text-secondary) hover:bg-(--surface-150) hover:text-(--text)"
                      >
                        <span className="truncate">{short}</span>
                      </button>
                    </Tooltip>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      }
      secondaryButton={{ label: "Cancel", onClick: onClose }}
    />
  );
}
