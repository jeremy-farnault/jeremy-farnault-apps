import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { describe, expect, it, vi } from "vitest";

// The shared config, without its database or email: only its session settings are used here.
vi.mock("server-only", () => ({}));
vi.mock("@jf/db", () => ({ db: {} }));
vi.mock("./email", () => ({ sendEmail: vi.fn() }));
const { auth } = await import("./auth");

type Store = Record<string, Record<string, unknown>[]>;

/** A Better Auth with the fleet's session and user settings, on an in-memory database. */
function testAuth() {
  const store: Store = { user: [], session: [], account: [], verification: [] };
  const instance = betterAuth({
    database: memoryAdapter(store),
    secret: "test-secret-test-secret-test-secret-32",
    baseURL: "http://localhost:3000",
    emailAndPassword: { enabled: true },
    user: auth.options.user,
    session: auth.options.session,
  });
  return { instance, store };
}

/** Applies Set-Cookie headers to a cookie jar, the way a browser would. */
function applyCookies(jar: Map<string, string>, headers: Headers) {
  for (const line of headers.getSetCookie()) {
    const [pair = "", ...attrs] = line.split(";");
    const [name = "", ...rest] = pair.split("=");
    const expired = attrs.some((a) => /max-age=0\b/i.test(a.trim()));
    if (expired || rest.join("=") === "") jar.delete(name.trim());
    else jar.set(name.trim(), rest.join("="));
  }
}

const cookieHeader = (jar: Map<string, string>) =>
  new Headers({ cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") });

async function signedIn() {
  const { instance, store } = testAuth();
  const jar = new Map<string, string>();
  const { headers } = await instance.api.signUpEmail({
    body: { email: "a@example.com", password: "a-long-password", name: "A" },
    returnHeaders: true,
  });
  applyCookies(jar, headers);
  return { instance, store, jar };
}

describe("Session cookie cache (fleet-wide)", () => {
  it("keeps a signed copy of the session for 5 minutes", () => {
    expect(auth.options.session?.cookieCache).toEqual({ enabled: true, maxAge: 300 });
  });

  it("reads the session from the cookie, not the database, while it's fresh", async () => {
    const { instance, store, jar } = await signedIn();
    expect([...jar.keys()].some((k) => k.endsWith("session_data"))).toBe(true);

    // The database forgets the session: only the cookie can answer now.
    store.session = [];
    const cached = await instance.api.getSession({ headers: cookieHeader(jar) });
    const fromDb = await instance.api.getSession({
      headers: cookieHeader(jar),
      query: { disableCookieCache: true },
    });

    expect(cached?.user.email).toBe("a@example.com");
    expect(fromDb).toBeNull();
  });

  it("signs out at once on the device that signs out", async () => {
    const { instance, jar } = await signedIn();

    const { headers } = await instance.api.signOut({
      headers: cookieHeader(jar),
      returnHeaders: true,
    });
    applyCookies(jar, headers);

    await expect(instance.api.getSession({ headers: cookieHeader(jar) })).resolves.toBeNull();
  });

  it("applies a role change once the cached copy is refreshed (up to 5 minutes)", async () => {
    const { instance, store, jar } = await signedIn();
    const user = store.user?.[0];
    if (user) user.role = "admin";

    const cached = await instance.api.getSession({ headers: cookieHeader(jar) });
    const fresh = await instance.api.getSession({
      headers: cookieHeader(jar),
      query: { disableCookieCache: true },
    });

    expect((cached?.user as { role?: string }).role).toBe("basic");
    expect((fresh?.user as { role?: string }).role).toBe("admin");
  });
});
