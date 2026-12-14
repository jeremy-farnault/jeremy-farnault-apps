export type RouteProfile = "walking" | "cycling" | "driving";

const BASE = "https://api.mapbox.com/directions/v5/mapbox";

type DirectionsRoute = {
  geometry: {
    type: "LineString";
    coordinates: [number, number][];
  };
  duration: number;
  distance: number;
};

type DirectionsResponse = {
  routes: DirectionsRoute[];
};

export type RouteResult = {
  geometry: DirectionsRoute["geometry"];
  duration: number;
  distance: number;
};

export const ROUTE_PROFILES: readonly RouteProfile[] = ["walking", "cycling", "driving"];

/**
 * The token for Directions, which is billed: server only, never sent to the browser.
 * Falls back to the public map token until `MAPBOX_DIRECTIONS_TOKEN` is set.
 */
export function directionsToken(): string | undefined {
  return process.env.MAPBOX_DIRECTIONS_TOKEN || process.env.NEXT_PUBLIC_MAPBOX_TOKEN || undefined;
}

/** Server only: asks Mapbox Directions for a route. The browser goes through /api/route. */
export async function fetchMapboxRoute(
  from: { longitude: number; latitude: number },
  to: { longitude: number; latitude: number },
  token: string,
  profile: RouteProfile = "walking"
): Promise<RouteResult | null> {
  const coords = `${from.longitude},${from.latitude};${to.longitude},${to.latitude}`;
  const url = `${BASE}/${profile}/${coords}?geometries=geojson&overview=full&exclude=ferry&access_token=${token}`;
  // A network error, a refusal or a malformed reply all mean "no route": callers recover from null.
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const data: DirectionsResponse = await res.json();
    const route = data.routes?.[0];
    if (!route) return null;
    return { geometry: route.geometry, duration: route.duration, distance: route.distance };
  } catch {
    return null;
  }
}

export function formatDuration(seconds: number): string {
  const mins = Math.round(seconds / 60);
  return mins < 1 ? "< 1 min" : `${mins} min`;
}

export function formatDistance(meters: number): string {
  return meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`;
}
