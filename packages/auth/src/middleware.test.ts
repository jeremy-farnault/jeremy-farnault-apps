import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { createAuthMiddleware, isPublicPath } from "./middleware";

function visit(path: string, cookie?: string) {
  return new NextRequest(`https://noter.jeremyfarnault.com${path}`, {
    headers: cookie ? { cookie } : {},
  });
}

describe("isPublicPath", () => {
  it.each([
    "/changelog",
    "/api/auth/session",
    "/sw.js",
    "/manifest.json",
    "/icons/icon-192x192.png",
  ])("lets %s through", (path) => expect(isPublicPath(path)).toBe(true));

  it.each(["/", "/note/1", "/api/chat", "/api/authx", "/changelogs"])("guards %s", (path) =>
    expect(isPublicPath(path)).toBe(false)
  );

  it("adds the app's own paths", () => {
    expect(isPublicPath("/api/cron/reminders", ["/api/cron"])).toBe(true);
  });
});

describe("createAuthMiddleware", () => {
  const middleware = createAuthMiddleware({ publicPaths: ["/api/cron"] });

  it("sends a visitor without a session to sign-in, coming back afterwards", () => {
    const res = middleware(visit("/note/1"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      `http://localhost:3003/login?redirect=${encodeURIComponent("https://noter.jeremyfarnault.com/note/1")}`
    );
  });

  it("lets a session cookie through, secure or not", () => {
    expect(
      middleware(visit("/", "better-auth.session_token=x")).headers.get("location")
    ).toBeNull();
    expect(
      middleware(visit("/", "__Secure-better-auth.session_token=x")).headers.get("location")
    ).toBeNull();
  });

  it("lets public paths through without a session", () => {
    expect(middleware(visit("/api/cron/reminders")).headers.get("location")).toBeNull();
    expect(middleware(visit("/manifest.json")).headers.get("location")).toBeNull();
  });
});
