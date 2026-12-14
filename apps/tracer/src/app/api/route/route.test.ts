import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@jf/auth", () => ({ auth: { api: { getSession: vi.fn() } } }));

import { auth } from "@jf/auth";
import { GET } from "./route";

const getSession = vi.mocked(auth.api.getSession);
const originalFetch = global.fetch;

function route(query = "from=35.75,139.72&to=35.68,139.76&profile=cycling") {
  return GET(new NextRequest(`http://localhost:3012/api/route?${query}`));
}

function withRole(role: string) {
  return { user: { id: "user-1", role } } as unknown as Awaited<
    ReturnType<typeof auth.api.getSession>
  >;
}

const mapboxReply = {
  routes: [
    {
      geometry: { type: "LineString", coordinates: [[139.72, 35.75]] },
      duration: 600,
      distance: 2000,
    },
  ],
};

beforeEach(() => {
  global.fetch = vi.fn().mockResolvedValue(Response.json(mapboxReply));
  vi.stubEnv("NEXT_PUBLIC_MAPBOX_TOKEN", "pk.public");
  vi.stubEnv("MAPBOX_DIRECTIONS_TOKEN", "sk.server");
});

afterEach(() => {
  global.fetch = originalFetch;
  getSession.mockReset();
  vi.unstubAllEnvs();
});

describe("GET /api/route", () => {
  it("returns 401 when there is no session, without calling Mapbox", async () => {
    getSession.mockResolvedValue(null);
    expect((await route()).status).toBe(401);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("returns 403 for a basic user, without calling Mapbox", async () => {
    getSession.mockResolvedValue(withRole("basic"));
    expect((await route()).status).toBe(403);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("returns 400 for an unknown profile", async () => {
    getSession.mockResolvedValue(withRole("approved"));
    expect((await route("from=35.75,139.72&to=35.68,139.76&profile=flying")).status).toBe(400);
  });

  it("asks Mapbox with the server-only token and returns the route", async () => {
    getSession.mockResolvedValue(withRole("approved"));
    const res = await route();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      geometry: mapboxReply.routes[0]?.geometry,
      duration: 600,
      distance: 2000,
    });
    const url = String(vi.mocked(global.fetch).mock.calls[0]?.[0]);
    expect(url).toContain("/cycling/139.72,35.75;139.76,35.68");
    expect(url).toContain("access_token=sk.server");
    expect(url).not.toContain("pk.public");
  });
});
