import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@jf/auth", () => ({ auth: { api: { getSession: vi.fn() } } }));

import { auth } from "@jf/auth";
import { GET } from "./route";

const getSession = vi.mocked(auth.api.getSession);
const originalFetch = global.fetch;

function plan() {
  return GET(
    new NextRequest(
      "http://localhost:3012/api/transit?origin=35.75,139.72&destination=35.68,139.76"
    )
  );
}

function withRole(role: string) {
  return { user: { id: "user-1", role } } as unknown as Awaited<
    ReturnType<typeof auth.api.getSession>
  >;
}

beforeEach(() => {
  global.fetch = vi.fn();
  vi.stubEnv("NEXT_PUBLIC_MAPBOX_TOKEN", "pk.test");
});

afterEach(() => {
  global.fetch = originalFetch;
  getSession.mockReset();
  vi.unstubAllEnvs();
});

describe("GET /api/transit", () => {
  it("returns 401 when there is no session, without calling Mapbox", async () => {
    getSession.mockResolvedValue(null);
    expect((await plan()).status).toBe(401);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("returns 403 for a basic user, without calling Mapbox", async () => {
    getSession.mockResolvedValue(withRole("basic"));
    expect((await plan()).status).toBe(403);
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
