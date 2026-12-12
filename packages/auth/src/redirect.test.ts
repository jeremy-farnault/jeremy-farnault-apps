import { afterEach, describe, expect, it, vi } from "vitest";
import { safeRedirect } from "./redirect";

describe("safeRedirect", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("follows the apps on the root domain", () => {
    expect(safeRedirect("https://financer.jeremyfarnault.com/?view=month")).toBe(
      "https://financer.jeremyfarnault.com/?view=month"
    );
    expect(safeRedirect("https://jeremyfarnault.com")).toBe("https://jeremyfarnault.com/");
  });

  it("follows a path on the auth app", () => {
    expect(safeRedirect("/signup")).toBe("/signup");
  });

  it("falls back when there's no redirect", () => {
    expect(safeRedirect(null)).toBe("/");
    expect(safeRedirect("", "/home")).toBe("/home");
  });

  it("refuses scripts, other sites and look-alikes", () => {
    for (const bad of [
      "javascript:alert(1)",
      "JavaScript:alert(1)",
      "data:text/html,hi",
      "https://evil.example.com",
      "https://jeremyfarnault.com.evil.example.com",
      "https://evil-jeremyfarnault.com",
      "http://financer.jeremyfarnault.com",
      "https://user:pass@financer.jeremyfarnault.com",
      "//evil.example.com",
      "/\\evil.example.com",
      "not a url",
    ]) {
      expect(safeRedirect(bad), bad).toBe("/");
    }
  });

  it("allows localhost only outside production", () => {
    expect(safeRedirect("http://localhost:3009/")).toBe("http://localhost:3009/");
    vi.stubEnv("NODE_ENV", "production");
    expect(safeRedirect("http://localhost:3009/")).toBe("/");
  });
});
