import { afterEach, describe, expect, it, vi } from "vitest";
import { isTrustedOrigin, trustedOriginPatterns } from "./origins";

afterEach(() => vi.unstubAllEnvs());

describe("isTrustedOrigin", () => {
  it("accepts the root domain and its subdomains over https", () => {
    expect(isTrustedOrigin("https://jeremyfarnault.com")).toBe(true);
    expect(isTrustedOrigin("https://financer.jeremyfarnault.com")).toBe(true);
  });

  it("refuses other sites, plain http and look-alikes", () => {
    expect(isTrustedOrigin(null)).toBe(false);
    expect(isTrustedOrigin("https://evil.example")).toBe(false);
    expect(isTrustedOrigin("http://financer.jeremyfarnault.com")).toBe(false);
    expect(isTrustedOrigin("https://jeremyfarnault.com.evil.example")).toBe(false);
    expect(isTrustedOrigin("https://financer.jeremyfarnault.com/path")).toBe(false);
  });

  it("accepts localhost only outside production", () => {
    expect(isTrustedOrigin("http://localhost:3009")).toBe(true);
    vi.stubEnv("NODE_ENV", "production");
    expect(isTrustedOrigin("http://localhost:3009")).toBe(false);
  });

  it("accepts the extra origins from TRUSTED_ORIGINS", () => {
    vi.stubEnv("TRUSTED_ORIGINS", "https://a.example, https://b.example");
    expect(isTrustedOrigin("https://b.example")).toBe(true);
    expect(trustedOriginPatterns()).toContain("https://a.example");
  });
});
