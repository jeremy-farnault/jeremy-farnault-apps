import { afterEach, describe, expect, it, vi } from "vitest";

const getSession = vi.hoisted(() => vi.fn());
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("./auth", () => ({ auth: { api: { getSession } } }));

import { appAccess, hasRole, roleOf } from "./access";
import { getAppAccess, getViewerRole, requireAppAccess } from "./get-app-access";

function session(role: string | null, accessRequestedAt: Date | null = null) {
  return { user: { role, accessRequestedAt } };
}

afterEach(() => {
  getSession.mockReset();
});

describe("appAccess", () => {
  it("opens a gated app to approved and admin users", () => {
    expect(appAccess(session("approved"), "aider")).toEqual({ status: "open" });
    expect(appAccess(session("admin"), "aider")).toEqual({ status: "open" });
  });

  it("locks a gated app for a basic user, with the app's reason", () => {
    expect(appAccess(session("basic"), "aider")).toEqual({
      status: "locked",
      reason: "Aider runs on a small home server.",
      requested: false,
    });
  });

  it("says whether the user has already asked for access", () => {
    const access = appAccess(session("basic", new Date("2026-11-30")), "aider");
    expect(access).toMatchObject({ status: "locked", requested: true });
  });

  it("locks a gated app for a signed-out viewer", () => {
    expect(appAccess(null, "aider")).toMatchObject({ status: "locked", requested: false });
  });

  it("treats a missing or unknown role as basic", () => {
    expect(appAccess(session(null), "aider").status).toBe("locked");
    expect(appAccess(session("superuser"), "aider").status).toBe("locked");
  });

  it("leaves free apps open to everyone", () => {
    expect(appAccess(session("basic"), "noter")).toEqual({ status: "open" });
    expect(appAccess(null, "noter")).toEqual({ status: "open" });
  });
});

describe("roles", () => {
  it("orders admin above approved above basic", () => {
    expect(hasRole("admin", "approved")).toBe(true);
    expect(hasRole("approved", "approved")).toBe(true);
    expect(hasRole("basic", "approved")).toBe(false);
    expect(hasRole("approved", "admin")).toBe(false);
    expect(hasRole("basic", "basic")).toBe(true);
  });

  it("reads the role off the session", () => {
    expect(roleOf(session("admin"))).toBe("admin");
    expect(roleOf(undefined)).toBe("basic");
  });
});

describe("getAppAccess", () => {
  it("reads the current session and returns its access", async () => {
    const current = session("basic");
    getSession.mockResolvedValue(current);
    const result = await getAppAccess("aider");
    expect(result.session).toBe(current);
    expect(result.role).toBe("basic");
    expect(result.access.status).toBe("locked");
  });
});

describe("getViewerRole", () => {
  it("returns the current viewer's role, basic when signed out", async () => {
    getSession.mockResolvedValue(session("approved"));
    expect(await getViewerRole()).toBe("approved");
    getSession.mockResolvedValue(null);
    expect(await getViewerRole()).toBe("basic");
  });
});

describe("requireAppAccess", () => {
  it("returns the user id when the app is open to them", async () => {
    getSession.mockResolvedValue({ user: { id: "user-1", role: "approved" } });
    expect(await requireAppAccess("aider")).toBe("user-1");
  });

  it("refuses a signed-out caller and a basic user", async () => {
    getSession.mockResolvedValue(null);
    await expect(requireAppAccess("aider")).rejects.toThrow("Unauthorized");
    getSession.mockResolvedValue({ user: { id: "user-1", role: "basic" } });
    await expect(requireAppAccess("aider")).rejects.toThrow("Forbidden");
  });
});
