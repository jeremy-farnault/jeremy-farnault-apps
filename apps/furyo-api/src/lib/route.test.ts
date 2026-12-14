import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@jf/auth", () => ({
  auth: { api: { getSession: vi.fn(async () => ({ user: { id: "user-1" } })) } },
}));

import { isAppOrigin } from "./cors";
import { withSession } from "./route";

describe("withSession", () => {
  it("turns a handler that throws into a 500 that keeps its CORS headers", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const route = withSession(isAppOrigin, async () => {
      throw new Error("boom");
    });
    const origin = "https://noter.jeremyfarnault.com";
    const res = await route(
      new NextRequest("https://furyo-api.jeremyfarnault.com/api/status", { headers: { origin } })
    );
    expect(res.status).toBe(500);
    expect(res.headers.get("access-control-allow-origin")).toBe(origin);
  });
});
