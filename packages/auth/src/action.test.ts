import { notFound, redirect } from "next/navigation";
import { describe, expect, it, vi } from "vitest";
import { ActionError, GENERIC_ACTION_ERROR, action, errorMessage, unwrap } from "./action";

describe("action", () => {
  it("returns the data when the action succeeds", async () => {
    const add = action(async (a: number, b: number) => a + b);
    expect(await add(2, 3)).toEqual({ ok: true, data: 5 });
  });

  it("keeps an ActionError's message", async () => {
    const fail = action(async () => {
      throw new ActionError("Name is required");
    });
    expect(await fail()).toEqual({ ok: false, error: "Name is required" });
  });

  it("hides any other error behind a generic message and logs it", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const fail = action(async () => {
      throw new Error("duplicate key value violates unique constraint");
    });
    expect(await fail()).toEqual({ ok: false, error: GENERIC_ACTION_ERROR });
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });

  it("rethrows redirect and notFound", async () => {
    await expect(action(async () => redirect("/login"))()).rejects.toThrow("NEXT_REDIRECT");
    await expect(action(async () => notFound())()).rejects.toThrow();
  });
});

describe("unwrap", () => {
  it("returns the data of a successful result", async () => {
    expect(await unwrap(Promise.resolve({ ok: true as const, data: "x" }))).toBe("x");
  });

  it("throws an Error carrying the action's message", async () => {
    await expect(unwrap({ ok: false, error: "Name is required" })).rejects.toThrow(
      "Name is required"
    );
  });
});

describe("errorMessage", () => {
  it("uses the error's message, or the generic one", () => {
    expect(errorMessage(new Error("Name is required"))).toBe("Name is required");
    expect(errorMessage("oops")).toBe(GENERIC_ACTION_ERROR);
    expect(errorMessage(new Error(""))).toBe(GENERIC_ACTION_ERROR);
  });
});
