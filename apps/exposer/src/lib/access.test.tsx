import { type AccessSession, appAccess } from "@jf/auth/access";
import { ActionError, unwrap } from "@jf/auth/action";
import { afterEach, describe, expect, it, vi } from "vitest";

// Exposer's gate, route by route: viewing a portfolio is open to everyone, making or changing
// one needs approval. The session is a stand-in; the gate itself is the real one.
const m = vi.hoisted(() => ({
  session: null as (AccessSession & { user: { id: string; name: string } }) | null,
  withTransaction: vi.fn(),
  getFeedPage: vi.fn(async () => ({ items: [], nextCursor: null })),
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@jf/auth", () => ({
  auth: { api: { getSession: async () => m.session } },
  getSession: async () => m.session,
  requireAppAccess: async (appId: string) => {
    if (!m.session) throw new ActionError("Unauthorized");
    if (appAccess(m.session, appId).status === "locked") throw new ActionError("Forbidden");
    return m.session.user.id;
  },
}));
vi.mock("@jf/db", () => ({
  db: {
    select: () => ({ from: () => ({ where: () => ({ limit: async () => [{ handle: "sam" }] }) }) }),
  },
  user: {},
  withTransaction: m.withTransaction,
}));
vi.mock("./queries", () => ({
  getUserByHandle: async (handle: string) => (handle === "sam" ? { id: "owner" } : null),
  getFeedPage: m.getFeedPage,
  getFilterableTags: async () => [],
}));
vi.mock("./tags", () => ({ resolveTagIds: async () => [] }));
vi.mock("@jf/storage", () => ({
  deleteObjects: vi.fn(),
  ownsKey: (app: string, userId: string, key: string) => key.startsWith(`${app}/${userId}/`),
  presignImageUpload: vi.fn(),
  publicUrl: (key: string) => key,
}));

import HandlePage from "../app/[handle]/page";
import { ExposerLock } from "../components/exposer-lock";
import { PortfolioFeed } from "../components/portfolio-feed";
import { fetchFeedPageAction } from "./actions";
import { createItemAction } from "./item-actions";

function signIn(id: string, role: string) {
  m.session = { user: { id, name: "Sam", role } };
}

const openPortfolio = async () =>
  (await HandlePage({ params: Promise.resolve({ handle: "sam" }) })) as { type: unknown };

afterEach(() => {
  m.session = null;
  vi.clearAllMocks();
});

describe("Exposer's gate", () => {
  it("shows a shared portfolio to a basic visitor and to a signed-out one", async () => {
    signIn("visitor", "basic");
    expect((await openPortfolio()).type).toBe(PortfolioFeed);
    m.session = null;
    expect((await openPortfolio()).type).toBe(PortfolioFeed);
  });

  it("loads more of a shared portfolio for a basic visitor", async () => {
    signIn("visitor", "basic");
    await unwrap(fetchFeedPageAction("sam", null, { tags: [], from: null, to: null }));
    expect(m.getFeedPage).toHaveBeenCalledWith("owner", false, null, expect.anything());
  });

  it("shows the lock to a basic owner on their own portfolio", async () => {
    signIn("owner", "basic");
    expect((await openPortfolio()).type).toBe(ExposerLock);
  });

  it("refuses to make an item for a basic user, before touching the database", async () => {
    signIn("visitor", "basic");
    const input = {
      title: null,
      description: null,
      date: "2026-11-30",
      visibility: "public" as const,
      photos: [{ storageKey: "exposer/visitor/photo.jpg", width: 1, height: 1 }],
      tags: [],
    };
    await expect(unwrap(createItemAction(input))).rejects.toThrow("Forbidden");
    expect(m.withTransaction).not.toHaveBeenCalled();
    signIn("visitor", "approved");
    await unwrap(createItemAction(input));
    expect(m.withTransaction).toHaveBeenCalledTimes(1);
  });
});
