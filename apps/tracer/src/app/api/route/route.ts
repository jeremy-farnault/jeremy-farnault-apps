import {
  ROUTE_PROFILES,
  type RouteProfile,
  type RouteResult,
  directionsToken,
  fetchMapboxRoute,
} from "@/lib/directions";
import { parseLatLng, refuseDirections } from "@/lib/directions-access";
import { type NextRequest, NextResponse } from "next/server";

// GET /api/route?from=lat,lng&to=lat,lng&profile=walking → a route, or null when there is none.
export async function GET(request: NextRequest): Promise<NextResponse<RouteResult | null>> {
  const refused = await refuseDirections(request);
  if (refused) return refused;

  const { searchParams } = request.nextUrl;
  const from = parseLatLng(searchParams.get("from"));
  const to = parseLatLng(searchParams.get("to"));
  const profile = (searchParams.get("profile") ?? "walking") as RouteProfile;
  if (!from || !to || !ROUTE_PROFILES.includes(profile)) {
    return NextResponse.json(null, { status: 400 });
  }

  const token = directionsToken();
  if (!token) return NextResponse.json(null, { status: 503 });

  return NextResponse.json(await fetchMapboxRoute(from, to, token, profile));
}
