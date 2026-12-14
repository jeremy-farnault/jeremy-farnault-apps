import { auth } from "@jf/auth";
import { appAccess } from "@jf/auth/access";
import { type NextRequest, NextResponse } from "next/server";

/**
 * Mapbox Directions is billed, so only signed-in users with access to Tracer may reach it.
 * Returns the response to send when they may not, or null when they may.
 */
export async function refuseDirections(request: NextRequest): Promise<NextResponse<null> | null> {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json(null, { status: 401 });
  if (appAccess(session, "tracer").status === "locked") {
    return NextResponse.json(null, { status: 403 });
  }
  return null;
}

export function parseLatLng(s: string | null): { latitude: number; longitude: number } | null {
  if (!s) return null;
  const parts = s.split(",");
  if (parts.length !== 2) return null;
  const lat = Number.parseFloat(parts[0] ?? "");
  const lng = Number.parseFloat(parts[1] ?? "");
  if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
  return { latitude: lat, longitude: lng };
}
