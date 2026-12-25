import { describe, expect, it, vi } from "vitest";
import {
  isOffline,
  markOffline,
  markOnline,
  retryWhenOnline,
  subscribeConnection,
} from "./connection";

describe("connection", () => {
  it("retries the latest save per key once back online, and tells listeners", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeConnection(listener);
    markOffline();
    expect(isOffline()).toBe(true);
    const first = vi.fn();
    const latest = vi.fn();
    const other = vi.fn();
    retryWhenOnline("note-1", first);
    retryWhenOnline("note-1", latest);
    retryWhenOnline("note-2", other);
    markOnline();
    expect(isOffline()).toBe(false);
    expect(first).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledOnce();
    expect(other).toHaveBeenCalledOnce();
    expect(listener).toHaveBeenCalledTimes(2);
    markOnline();
    expect(latest).toHaveBeenCalledOnce();
    unsubscribe();
  });
});
