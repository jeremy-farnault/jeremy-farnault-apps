"use client";

import { PLAYER_HOME } from "@/config/game";
import { deferredSaveStorage, flushSave, takeLegacySave } from "@/lib/save";
import type { CharacterPosition, TravelState } from "@/lib/travel";
import { create } from "zustand";
import { persist } from "zustand/middleware";

// Shared player position + travel state, read by the map and by systems outside it (the NPC
// pursuit AI) through a selector, or getState() for reads that shouldn't re-render. The position
// moves every animation frame while traveling, so the save is deferred (see lib/save.ts).
type TravelStore = {
  position: CharacterPosition;
  travel: TravelState | null;
  setPosition: (position: CharacterPosition) => void;
  setTravel: (travel: TravelState | null) => void;
};

const KEY = "tracer:travel-store";

export const useTravelStore = create<TravelStore>()(
  persist(
    (set) => ({
      position: PLAYER_HOME,
      travel: null,
      setPosition: (position) => set({ position }),
      setTravel: (travel) => set({ travel }),
    }),
    {
      name: KEY,
      version: 1,
      storage: deferredSaveStorage<Pick<TravelStore, "position" | "travel">>(),
      partialize: (s) => ({ position: s.position, travel: s.travel }),
    }
  )
);

const legacyTravel = takeLegacySave<TravelState>("tracer:travel", KEY);
const legacyPosition = takeLegacySave<CharacterPosition>("tracer:position", KEY);
if (legacyTravel || legacyPosition) {
  useTravelStore.setState({
    // Trips saved before per-leg animation have no `legs`: drop them.
    travel: Array.isArray(legacyTravel?.legs) ? legacyTravel : null,
    position: legacyPosition ?? PLAYER_HOME,
  });
  flushSave();
}

// Instantly moves the player (ejected home after a defeat, or finalized at an offline arrival
// point), cancelling any journey.
export function teleportTo(position: CharacterPosition): void {
  useTravelStore.setState({ travel: null, position });
  flushSave();
}

// Where the player is committed to being: the travel destination's coordinates
// while traveling, otherwise the current position (idle, or stationary in a POI
// action). Read imperatively — the NPC AI samples this at decision time.
export function committedEndpoint(): CharacterPosition {
  const { position, travel } = useTravelStore.getState();
  if (travel && travel.destinationLng !== undefined && travel.destinationLat !== undefined) {
    return { longitude: travel.destinationLng, latitude: travel.destinationLat };
  }
  return position;
}
