import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@jf/db", () => ({ db: {}, account: {} }));
vi.mock("./email", () => ({ sendEmail: vi.fn() }));

const { sendPasswordReset } = await import("./password");

const user = { id: "u1", email: "me@example.com" };

describe("sendPasswordReset", () => {
  it("emails the link to an account with a password", async () => {
    const send = vi.fn(async (_email: { to: string; subject: string; html: string }) => {});
    await sendPasswordReset(
      { user, url: "https://auth/x" },
      { hasPassword: async () => true, send }
    );
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: "me@example.com" }));
    expect(send.mock.calls[0]?.[0]?.html).toContain("https://auth/x");
  });

  it("sends nothing to a Google-only account, so a reset can't add a password", async () => {
    const send = vi.fn(async (_email: { to: string; subject: string; html: string }) => {});
    await sendPasswordReset(
      { user, url: "https://auth/x" },
      { hasPassword: async () => false, send }
    );
    expect(send).not.toHaveBeenCalled();
  });
});
