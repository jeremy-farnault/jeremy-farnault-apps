import { describe, expect, it, vi } from "vitest";
import { isOffline, markOffline, markOnline, subscribeConnection } from "./connection";

describe("connection", () => {
  it("tells listeners when it changes, once per change", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeConnection(listener);
    markOffline();
    expect(isOffline()).toBe(true);
    markOffline();
    markOnline();
    expect(isOffline()).toBe(false);
    markOnline();
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
  });
});
