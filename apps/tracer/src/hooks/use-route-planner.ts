"use client";

import type { Poi } from "@/config/game";
import { HOME_POI, POIS } from "@/config/game";
import { NPCS } from "@/config/npcs";
import type { RouteProfile, RouteResult } from "@/lib/directions";
import { log } from "@/lib/log";
import { isNearPoi } from "@/lib/pursuit";
import { fetchRoute } from "@/lib/route-client";
import { type TransitApiResponse, type TransitPlan, fetchTransitRoute } from "@/lib/transit";
import type { CharacterPosition, TravelLeg } from "@/lib/travel";
import { useState } from "react";

export type TravelMode = "walking" | "transit";

type Vehicle = { name: string; profile: RouteProfile } | null | undefined;

function planToTravelLegs(plan: TransitPlan): TravelLeg[] {
  return plan.legs.map((l) => ({ coordinates: l.coordinates, durationSec: l.durationSec }));
}

/**
 * The "Go here" flow: fetch a route on foot (or by vehicle), optionally a transit plan, show
 * them, and set off. `startTravel` comes from useTravel.
 */
export function useRoutePlanner(options: {
  position: CharacterPosition;
  vehicle: Vehicle;
  startTravel: (poi: Poi, legs: TravelLeg[]) => void;
  onDepart: () => void;
}) {
  const { position, vehicle } = options;
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [routePoi, setRoutePoi] = useState<Poi | null>(null);
  const [loading, setLoading] = useState(false);
  // The last "Go here" found no route: the panel says so until the next selection.
  const [routeFailed, setRouteFailed] = useState(false);
  const [travelMode, setTravelMode] = useState<TravelMode>("walking");
  const [transitPlans, setTransitPlans] = useState<NonNullable<TransitApiResponse> | null>(null);
  const [transitMode, setTransitMode] = useState<"best" | "alternative">("best");
  const [transitLoading, setTransitLoading] = useState(false);
  const [transitUnavailable, setTransitUnavailable] = useState(false);

  function clear() {
    setRoute(null);
    setRoutePoi(null);
    setRouteFailed(false);
    setTransitPlans(null);
    setTransitMode("best");
    setTransitUnavailable(false);
    setTravelMode("walking");
  }

  async function planTo(poi: Poi) {
    setTravelMode("walking");
    setTransitPlans(null);
    setTransitMode("best");
    setTransitUnavailable(false);
    setRouteFailed(false);
    setLoading(true);
    const profile: RouteProfile = vehicle?.profile ?? "walking";
    try {
      let result = await fetchRoute(position, poi, profile);
      // No route for the vehicle's profile → fall back to walking.
      if (!result && profile !== "walking") {
        result = await fetchRoute(position, poi, "walking");
      }
      setRoute(result);
      setRoutePoi(result ? poi : null);
      setRouteFailed(!result);
    } finally {
      setLoading(false);
    }
  }

  async function selectTransit() {
    setTravelMode("transit");
    if (transitPlans || transitUnavailable || !routePoi) return;
    setTransitLoading(true);
    const result = await fetchTransitRoute(position, routePoi);
    setTransitLoading(false);
    if (!result) {
      setTransitUnavailable(true);
      setTravelMode("walking");
      return;
    }
    setTransitPlans(result);
    setTransitMode("best");
  }

  // The selected transit plan: the chosen one of two, else the only one.
  const activePlan: TransitPlan | null =
    transitPlans === null
      ? null
      : "best" in transitPlans
        ? transitPlans[transitMode]
        : transitPlans;

  function confirm() {
    if (!routePoi) return;
    const dest = routePoi;
    const legs: TravelLeg[] | null =
      travelMode === "transit" && activePlan
        ? planToTravelLegs(activePlan)
        : route
          ? [{ coordinates: route.geometry.coordinates, durationSec: route.duration }]
          : null;
    if (!legs) return;
    const origin = [...POIS, HOME_POI, ...NPCS].find(
      (p) => p.id !== dest.id && isNearPoi(position, p)
    );
    const mode =
      travelMode === "walking"
        ? vehicle
          ? `by ${vehicle.name.toLowerCase()}`
          : "on foot"
        : "by transit";
    log({
      category: "travel",
      message: origin
        ? `Left ${origin.label}, heading to ${dest.label} (${mode})`
        : `Set off for ${dest.label} (${mode})`,
    });
    options.startTravel(dest, legs);
    options.onDepart();
    clear();
  }

  const geometry: RouteResult["geometry"] | null =
    travelMode === "transit" && activePlan
      ? { type: "LineString", coordinates: activePlan.legs.flatMap((l) => l.coordinates) }
      : (route?.geometry ?? null);

  return {
    route,
    routePoi,
    loading,
    routeFailed,
    travelMode,
    setTravelMode,
    transitPlans,
    transitMode,
    setTransitMode,
    transitLoading,
    transitUnavailable,
    activePlan,
    geometry,
    clear,
    planTo,
    selectTransit,
    confirm,
  };
}

export type RoutePlanner = ReturnType<typeof useRoutePlanner>;
