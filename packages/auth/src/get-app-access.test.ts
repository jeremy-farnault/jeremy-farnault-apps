import { afterEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ session: null as { user: { id: string; role: string } } | null }));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));
vi.mock("./auth", () => ({ auth: { api: { getSession: async () => m.session } } }));

const { requireAppAccess, requireUserId } = await import("./get-app-access");

afterEach(() => {
  m.session = null;
  vi.unstubAllEnvs();
});

describe("requireUserId", () => {
  it("returns the signed-in user's id", async () => {
    m.session = { user: { id: "u1", role: "basic" } };
    expect(await requireUserId("financer")).toBe("u1");
  });

  it("sends a signed-out viewer to sign-in, back to the app afterwards", async () => {
    vi.stubEnv("NEXT_PUBLIC_AUTH_URL", "https://auth.example.com");
    await expect(requireUserId("unknown-app")).rejects.toThrow(
      "redirect:https://auth.example.com/login"
    );
  });
});

describe("requireAppAccess", () => {
  it("lets any signed-in user into a free app", async () => {
    m.session = { user: { id: "u1", role: "basic" } };
    expect(await requireAppAccess("financer")).toBe("u1");
  });

  it("refuses a basic user in a gated app, and a signed-out viewer anywhere", async () => {
    m.session = { user: { id: "u1", role: "basic" } };
    await expect(requireAppAccess("classer")).rejects.toThrow("Forbidden");
    m.session = null;
    await expect(requireAppAccess("financer")).rejects.toThrow("Unauthorized");
  });
});
