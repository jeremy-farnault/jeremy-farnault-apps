import type { RouteProfile, RouteResult } from "@/lib/directions";

type Point = { longitude: number; latitude: number };

/** Asks Tracer's /api/route for a route. A refusal or a network error means "no route": null. */
export async function fetchRoute(
  from: Point,
  to: Point,
  profile: RouteProfile = "walking"
): Promise<RouteResult | null> {
  const params = new URLSearchParams({
    from: `${from.latitude},${from.longitude}`,
    to: `${to.latitude},${to.longitude}`,
    profile,
  });
  try {
    const res = await fetch(`/api/route?${params}`);
    if (!res.ok) return null;
    return (await res.json()) as RouteResult | null;
  } catch {
    return null;
  }
}
