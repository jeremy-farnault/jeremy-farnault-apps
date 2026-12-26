import { describe, expect, it } from "vitest";
import { readProbe, signInHref } from "./auth";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("readProbe", () => {
  it("keeps a signed-in user as the snapshot", async () => {
    const result = await readProbe(
      json({
        session: { id: "s" },
        user: { id: "u1", email: "me@example.com", name: "Me", image: null, role: "admin" },
      })
    );
    expect(result).toEqual({
      kind: "signed-in",
      snapshot: {
        user: { id: "u1", email: "me@example.com", name: "Me", image: null, role: "admin" },
      },
    });
  });

  it("signs out only on an answer: a null session or a 401", async () => {
    expect(await readProbe(json(null))).toEqual({ kind: "rejected" });
    expect(await readProbe(json({ error: "Unauthorized" }, 401))).toEqual({ kind: "rejected" });
  });

  it("keeps the device's session when there's no answer to trust", async () => {
    expect(await readProbe(null)).toEqual({ kind: "unreachable" });
    expect(await readProbe(json({ error: "down" }, 503))).toEqual({ kind: "unreachable" });
    expect(await readProbe(new Response("<html>", { status: 200 }))).toEqual({
      kind: "unreachable",
    });
    expect(await readProbe(json({ user: { id: 1 } }))).toEqual({ kind: "unreachable" });
  });
});

describe("signInHref", () => {
  it("comes back to the page", () => {
    expect(signInHref("https://auth.example.com", "https://noter.example.com/note/1?x=1")).toBe(
      "https://auth.example.com/login?redirect=https%3A%2F%2Fnoter.example.com%2Fnote%2F1%3Fx%3D1"
    );
  });
});
