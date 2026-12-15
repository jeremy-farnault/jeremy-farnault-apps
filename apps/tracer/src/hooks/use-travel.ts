"use client";

import type { Poi } from "@/config/game";
import { flushSave } from "@/lib/save";
import {
  type CharacterPosition,
  type TravelLeg,
  type TravelState,
  getElapsedSeconds,
  interpolateLegs,
  makeTravelState,
  totalDurationSeconds,
} from "@/lib/travel";
import { useActionStore } from "@/stores/action-store";
import { useTravelStore } from "@/stores/travel-store";
import { useEffect, useRef } from "react";

export function useTravel(onArrive?: (state: TravelState) => void) {
  const onArriveRef = useRef(onArrive);
  useEffect(() => {
    onArriveRef.current = onArrive;
  }, [onArrive]);

  const travel = useTravelStore((s) => s.travel);
  const characterPosition = useTravelStore((s) => s.position);
  const setPosition = useTravelStore((s) => s.setPosition);
  const setTravel = useTravelStore((s) => s.setTravel);

  useEffect(() => {
    if (!travel) return;
    let raf = 0;
    const total = totalDurationSeconds(travel.legs);

    const tick = () => {
      const elapsed = getElapsedSeconds(travel);
      const pos = interpolateLegs(travel.legs, elapsed);
      setPosition(pos);

      if (elapsed >= total) {
        setTravel(null);
        flushSave();
        onArriveRef.current?.(travel);
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [travel, setPosition, setTravel]);

  function startTravel(poi: Poi, legs: TravelLeg[]) {
    if (useActionStore.getState().action) return;
    setTravel(makeTravelState(poi, legs));
    flushSave();
  }

  // Interrupt an in-progress journey (e.g. an NPC intercepts the player).
  // The player stays where they were caught.
  function stopTravel() {
    setTravel(null);
    flushSave();
  }

  // Instantly move the player to a position (e.g. ejected home after a defeat,
  // or finalized at an offline arrival point). Cancels any in-progress travel.
  function teleport(pos: CharacterPosition) {
    setTravel(null);
    setPosition(pos);
    flushSave();
  }

  return {
    characterPosition,
    isActive: travel !== null,
    startTravel,
    stopTravel,
    teleport,
    travel,
  };
}
