import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Stand-ins for the session, the email sender and Drizzle's update chain. `rowsUpdated` is how
// many rows the conditional update finds: 0 when the request time was already set.
const m = vi.hoisted(() => ({
  getSession: vi.fn(),
  sendEmail: vi.fn(),
  set: vi.fn(),
  rowsUpdated: 1,
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("./auth", () => ({ auth: { api: { getSession: m.getSession } } }));
vi.mock("./email", () => ({ sendEmail: m.sendEmail }));
vi.mock("@jf/db", () => ({
  user: { id: "user.id", accessRequestedAt: "user.accessRequestedAt" },
  db: {
    update: () => ({
      set: (values: unknown) => {
        m.set(values);
        const where = () => {
          const result = Promise.resolve(undefined);
          return Object.assign(result, {
            returning: async () => Array.from({ length: m.rowsUpdated }, () => ({ id: "user-1" })),
          });
        };
        return { where };
      },
    }),
  },
}));

import { requestAccess } from "./access-actions";

function basicUser(accessRequestedAt: Date | null = null) {
  return {
    user: {
      id: "user-1",
      name: "Sam <b>",
      email: "sam@example.com",
      role: "basic",
      accessRequestedAt,
    },
  };
}

beforeEach(() => {
  vi.stubEnv("ADMIN_EMAIL", "admin@example.com");
  m.rowsUpdated = 1;
  m.getSession.mockResolvedValue(basicUser());
  m.sendEmail.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe("requestAccess", () => {
  it("stores the request time and emails the admin once, naming the user and the app", async () => {
    await requestAccess("aider");

    expect(m.set).toHaveBeenCalledWith({ accessRequestedAt: expect.any(Date) });
    expect(m.sendEmail).toHaveBeenCalledTimes(1);
    const email = m.sendEmail.mock.calls[0]?.[0];
    expect(email.to).toBe("admin@example.com");
    expect(email.html).toContain("Sam &lt;b&gt;");
    expect(email.html).toContain("sam@example.com");
    expect(email.html).toContain("from Aider");
  });

  it("does nothing when the user has already asked", async () => {
    m.getSession.mockResolvedValue(basicUser(new Date("2026-11-29")));
    await requestAccess("aider");
    expect(m.set).not.toHaveBeenCalled();
    expect(m.sendEmail).not.toHaveBeenCalled();
  });

  it("sends nothing when a concurrent request already stored the time", async () => {
    m.rowsUpdated = 0;
    await requestAccess("aider");
    expect(m.sendEmail).not.toHaveBeenCalled();
  });

  it("does nothing from an app that's already open to the user", async () => {
    await requestAccess("noter");
    m.getSession.mockResolvedValue({ user: { ...basicUser().user, role: "approved" } });
    await requestAccess("aider");
    expect(m.set).not.toHaveBeenCalled();
    expect(m.sendEmail).not.toHaveBeenCalled();
  });

  it("refuses a signed-out caller", async () => {
    m.getSession.mockResolvedValue(null);
    await expect(requestAccess("aider")).rejects.toThrow("Unauthorized");
    expect(m.sendEmail).not.toHaveBeenCalled();
  });

  it("clears the request again when the email can't be sent", async () => {
    m.sendEmail.mockRejectedValue(new Error("Resend refused the email"));
    await expect(requestAccess("aider")).rejects.toThrow("Resend refused the email");
    expect(m.set).toHaveBeenLastCalledWith({ accessRequestedAt: null });
  });
});
