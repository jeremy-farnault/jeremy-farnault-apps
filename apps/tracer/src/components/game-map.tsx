"use client";

import { activeVehicle } from "@/config/equipment";
import { HOME_POI, MAP_INITIAL_VIEW, POIS, TOKYO_BOUNDS } from "@/config/game";
import type { GenericPoi, Poi } from "@/config/game";
import { NPCS } from "@/config/npcs";
import { ZONES, effectiveOwner, zoneStyle } from "@/config/zones";
import { useGameAction } from "@/hooks/use-game-action";
import { useNpcPursuit } from "@/hooks/use-npc-pursuit";
import { useOfflineCatch } from "@/hooks/use-offline-catch";
import { useRoutePlanner } from "@/hooks/use-route-planner";
import { useTravel } from "@/hooks/use-travel";
import { log } from "@/lib/log";
import { type PoiActionKind, poiActionFor } from "@/lib/poi-action";
import { detectsPlayer, isNearPoi } from "@/lib/pursuit";
import { useCharacterStore } from "@/stores/character-store";
import { PLAYER_ACTOR_ID, useEquipmentStore } from "@/stores/equipment-store";
import { useFilterStore } from "@/stores/filter-store";
import { usePursuitStore } from "@/stores/pursuit-store";
import { useRegionStore } from "@/stores/region-store";
import { useSelectionStore } from "@/stores/selection-store";
import { useZoneStore } from "@/stores/zone-store";
import { useEffect, useRef, useState } from "react";
import type { MapRef } from "react-map-gl/mapbox";
import MapGL, { Layer, Source } from "react-map-gl/mapbox";
import { ActionHud } from "./action-hud";
import { CharacterMarker } from "./character-marker";
import { EquipmentShopModal } from "./equipment-shop-modal";
import { HomeMarker } from "./home-marker";
import { KonbiniModal } from "./konbini-modal";
import { NpcMarker } from "./npc-marker";
import { PoiMarkers } from "./poi-markers";
import { RoutePanel } from "./route-panel";
import { SelectionPopup } from "./selection-popup";
import { TerritoryZone } from "./territory-zone";

interface GameMapProps {
  characterSelected: boolean;
}

// The map and what's drawn on it. The game's rules live in lib/ (resolveAction, poiActionFor,
// planOfflineCatches) and its flows in hooks/ (actions, routes, pursuit, offline catch-up).
export function GameMap({ characterSelected }: GameMapProps) {
  const { characterPosition, isActive, startTravel, stopTravel, travel } = useTravel((arrived) => {
    const label =
      arrived.destinationLabel ??
      [...POIS, HOME_POI, ...NPCS].find((p) => p.id === arrived.destinationId)?.label ??
      "your destination";
    log({ category: "arrival", message: `Arrived at ${label}`, toast: "default" });
  });
  const money = useCharacterStore((s) => s.money);
  const knowledge = useCharacterStore((s) => s.knowledge);
  const health = useCharacterStore((s) => s.health);
  const equipmentItems = useEquipmentStore((s) => s.items);
  const activeVeh = activeVehicle(equipmentItems, PLAYER_ACTOR_ID);
  const discoveredRegionIds = useRegionStore((s) => s.discoveredRegionIds);
  const capturedZoneIds = useZoneStore((s) => s.capturedZoneIds);
  const enabledCategories = useFilterStore((s) => s.enabledCategories);
  const enabledLines = useFilterStore((s) => s.enabledLines);
  const pendingSelectionId = useSelectionStore((s) => s.pendingSelectionId);
  const pendingCharacterFocusNonce = useSelectionStore((s) => s.pendingCharacterFocusNonce);
  const requestCharacterFocus = useSelectionStore((s) => s.requestCharacterFocus);
  const clearPending = useSelectionStore((s) => s.clearPending);
  const mapRef = useRef<MapRef | null>(null);
  const { action, t, beginAction, stopAction } = useGameAction();
  const planner = useRoutePlanner({
    position: characterPosition,
    vehicle: activeVeh,
    startTravel,
    onDepart: requestCharacterFocus,
  });
  const [shopOpen, setShopOpen] = useState(false);
  const [equipmentShop, setEquipmentShop] = useState<GenericPoi | null>(null);
  const [selectedPoi, setSelectedPoi] = useState<Poi | null>(null);

  function selectPoi(poi: Poi | null) {
    if (poi?.id !== planner.routePoi?.id) planner.clear();
    setSelectedPoi(poi);
  }

  function handleGoHere(poi: Poi) {
    if (isActive || action) return;
    setSelectedPoi(null);
    void planner.planTo(poi);
  }

  function runPoiAction(kind: PoiActionKind) {
    const poi = selectedPoi;
    if (!poi) return;
    setSelectedPoi(null);
    switch (kind) {
      case "konbini":
        setShopOpen(true);
        return;
      case "equipment-shop":
        if (poi.category !== "station" && poi.category !== "work") setEquipmentShop(poi);
        return;
      case "work":
        if (poi.category === "work") beginAction("work", { job: poi.job });
        return;
      case "explore":
        if (poi.category === "station") {
          beginAction("explore", { unlocksRegionId: poi.unlocksRegionId });
        }
        return;
      case "confront":
        beginAction("confront", { npcId: poi.id });
        return;
      default:
        beginAction(kind);
    }
  }

  const visiblePois = POIS.filter((p) => {
    // Home is rendered separately by HomeMarker.
    if (p.category === "home") return false;
    // Always show goal POIs (Enoshima).
    if (p.category === "goal") return true;
    // Non-station POIs require region discovery.
    if (p.category !== "station" && !discoveredRegionIds.includes(p.regionId)) return false;
    // Station filter: category gate, then line intersection.
    if (p.category === "station") {
      if (!enabledCategories.includes("station")) return false;
      if (p.lines.length === 0) return true;
      return p.lines.some((l) => enabledLines.includes(l));
    }
    return enabledCategories.includes(p.category);
  });

  const visibleNpcs = NPCS.filter((npc) => {
    const zone = ZONES.find((z) => typeof z.owner === "object" && z.owner.npcId === npc.id);
    if (!zone) return false;
    const owner = effectiveOwner(zone, capturedZoneIds);
    return (
      typeof owner === "object" &&
      owner.npcId === npc.id &&
      discoveredRegionIds.includes(zone.region)
    );
  });

  // A pursuing NPC reaching the player in the open fires this once → start the
  // forced confront, interrupting travel first (beginAction refuses during travel).
  useNpcPursuit(visibleNpcs, (npcId) => {
    const npc = NPCS.find((n) => n.id === npcId);
    if (!npc) return;
    if (isActive) stopTravel();
    const started = beginAction("confront", { npcId: npc.id, forced: true });
    if (started) {
      const live = usePursuitStore.getState().byId[npc.id]?.livePosition ?? {
        longitude: npc.longitude,
        latitude: npc.latitude,
      };
      usePursuitStore.getState().set(npc.id, {
        status: "confronting",
        livePosition: live,
        route: null,
        target: null,
      });
    }
  });
  const pursuits = usePursuitStore((s) => s.byId);

  useOfflineCatch(beginAction);

  // Opt-in confront targets the NPC's live (possibly moved) position.
  const selectedLivePos =
    selectedPoi && selectedPoi.category === "npc"
      ? (pursuits[selectedPoi.id]?.livePosition ?? selectedPoi)
      : selectedPoi;
  const nearSelected = selectedLivePos ? isNearPoi(characterPosition, selectedLivePos) : false;
  const canAct = !isActive && !action && nearSelected && selectedPoi !== null;
  const poiAction =
    canAct && selectedPoi ? poiActionFor(selectedPoi, { money, knowledge, health }) : null;
  // Anchor the selection popup to the NPC's live position too.
  const popupPoi =
    selectedPoi && selectedPoi.category === "npc" && selectedLivePos
      ? { ...selectedPoi, longitude: selectedLivePos.longitude, latitude: selectedLivePos.latitude }
      : selectedPoi;
  useEffect(() => {
    if (!pendingSelectionId) return;
    const poi = POIS.find((p) => p.id === pendingSelectionId);
    if (!poi) {
      clearPending();
      return;
    }
    const map = mapRef.current;
    if (map) {
      map.flyTo({
        center: [poi.longitude, poi.latitude],
        zoom: Math.max(map.getZoom(), 16),
      });
    }
    setSelectedPoi(poi);
    clearPending();
  }, [pendingSelectionId, clearPending]);

  // Track the latest character position via a ref so the flyTo effect below
  // can read it without listing coordinate deps. Without this, the effect
  // fires on every RAF tick during travel (60 Hz) and restarts flyTo each
  // frame — visible pan grinds to a halt and user gestures get blocked.
  const characterPositionRef = useRef(characterPosition);
  useEffect(() => {
    characterPositionRef.current = characterPosition;
  }, [characterPosition]);

  useEffect(() => {
    if (pendingCharacterFocusNonce === 0) return;
    const map = mapRef.current;
    if (!map) return;
    const { longitude, latitude } = characterPositionRef.current;
    map.flyTo({
      center: [longitude, latitude],
      zoom: Math.max(map.getZoom(), 16),
    });
  }, [pendingCharacterFocusNonce]);
  return (
    <div className="relative w-full h-full">
      <MapGL
        ref={mapRef}
        mapboxAccessToken={process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? ""}
        initialViewState={MAP_INITIAL_VIEW}
        style={{ width: "100%", height: "100%" }}
        mapStyle="mapbox://styles/haskkor/cmr6k3di9006x01r2erpzdftb"
        // Night in both modes: the HUD is light text on dark glass, so the map stays dark.
        config={{ basemap: { lightPreset: "night", showRoadLabels: false } }}
        maxBounds={TOKYO_BOUNDS}
      >
        {ZONES.filter((z) => discoveredRegionIds.includes(z.region)).map((z) => (
          <TerritoryZone
            key={z.id}
            id={z.id}
            data={z.boundary}
            {...zoneStyle(effectiveOwner(z, capturedZoneIds))}
          />
        ))}

        {planner.geometry && (
          <Source
            type="geojson"
            data={{ type: "Feature", properties: {}, geometry: planner.geometry }}
          >
            <Layer
              id="route-line"
              type="line"
              paint={{
                "line-color": "#ffaf51",
                "line-width": 4,
                "line-opacity": 0.9,
                "line-emissive-strength": 1,
              }}
              layout={{ "line-join": "round", "line-cap": "round" }}
            />
          </Source>
        )}

        {characterSelected && travel && (
          <Source
            type="geojson"
            data={{
              type: "Feature",
              properties: {},
              geometry: {
                type: "LineString",
                coordinates: travel.legs.flatMap((l) => l.coordinates),
              },
            }}
          >
            <Layer
              id="active-travel-line"
              type="line"
              paint={{
                "line-color": "#ffaf51",
                "line-width": 4,
                "line-opacity": 0.9,
                "line-emissive-strength": 1,
              }}
              layout={{ "line-join": "round", "line-cap": "round" }}
            />
          </Source>
        )}

        <HomeMarker poi={HOME_POI} onSelect={selectPoi} />
        <PoiMarkers pois={visiblePois} selectedId={selectedPoi?.id ?? null} onSelect={selectPoi} />
        {visibleNpcs.map((npc) => {
          const live = pursuits[npc.id]?.livePosition;
          return (
            <NpcMarker
              key={npc.id}
              npc={npc}
              longitude={live?.longitude ?? npc.longitude}
              latitude={live?.latitude ?? npc.latitude}
              detected={detectsPlayer(npc, characterPosition)}
              onSelect={selectPoi}
            />
          );
        })}
        <CharacterMarker
          longitude={characterPosition.longitude}
          latitude={characterPosition.latitude}
        />

        {selectedPoi && (
          <SelectionPopup
            poi={popupPoi ?? selectedPoi}
            onClose={() => selectPoi(null)}
            onGoHere={handleGoHere}
            disabled={isActive || !!action}
            {...(poiAction
              ? {
                  onAction: () => runPoiAction(poiAction.kind),
                  actionLabel: poiAction.label,
                  ...(poiAction.disabled !== undefined && { actionDisabled: poiAction.disabled }),
                  ...(poiAction.hint !== undefined && { actionHint: poiAction.hint }),
                }
              : {})}
          />
        )}
      </MapGL>

      {equipmentShop && (
        <EquipmentShopModal poi={equipmentShop} onClose={() => setEquipmentShop(null)} />
      )}

      {shopOpen && <KonbiniModal onClose={() => setShopOpen(false)} />}

      {action && <ActionHud action={action} t={t} onStop={() => stopAction()} />}

      <RoutePanel planner={planner} traveling={isActive} vehicle={activeVeh} />
    </div>
  );
}
