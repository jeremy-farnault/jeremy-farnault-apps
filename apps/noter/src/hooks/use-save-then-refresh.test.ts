import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSaveThenRefresh } from "./use-save-then-refresh";

const refresh = vi.fn();
vi.mock("@/lib/local/live", () => ({ refreshLocal: () => refresh() }));

beforeEach(() => {
  vi.useFakeTimers();
  refresh.mockClear();
});
afterEach(() => vi.useRealTimers());

describe("useSaveThenRefresh", () => {
  it("never refreshes while the note is open", async () => {
    const { result } = renderHook(() => useSaveThenRefresh());
    const save = vi.fn().mockResolvedValue(undefined);
    await act(() => result.current.run(save));
    act(() => result.current.schedule(save, 300));
    await act(() => vi.advanceTimersByTimeAsync(300));
    expect(save).toHaveBeenCalledTimes(2);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("debounces: only the last scheduled save runs", async () => {
    const { result } = renderHook(() => useSaveThenRefresh());
    const first = vi.fn().mockResolvedValue(undefined);
    const last = vi.fn().mockResolvedValue(undefined);
    act(() => result.current.schedule(first, 300));
    act(() => result.current.schedule(last, 300));
    await act(() => vi.advanceTimersByTimeAsync(300));
    expect(first).not.toHaveBeenCalled();
    expect(last).toHaveBeenCalledTimes(1);
  });

  it("refreshes once on close after a save", async () => {
    const { result, unmount } = renderHook(() => useSaveThenRefresh());
    await act(() => result.current.run(vi.fn().mockResolvedValue(undefined)));
    unmount();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("doesn't refresh on close when nothing was saved", () => {
    const { unmount } = renderHook(() => useSaveThenRefresh());
    unmount();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("still runs a save waiting when the note closes, then refreshes", async () => {
    const { result, unmount } = renderHook(() => useSaveThenRefresh());
    const save = vi.fn().mockResolvedValue(undefined);
    act(() => result.current.schedule(save, 300));
    unmount();
    expect(refresh).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(300);
    expect(save).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("waits for a save in flight before refreshing", async () => {
    const { result, unmount } = renderHook(() => useSaveThenRefresh());
    let finish = () => {};
    const save = () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      });
    let running: Promise<void> = Promise.resolve();
    act(() => {
      running = result.current.run(save);
    });
    unmount();
    expect(refresh).not.toHaveBeenCalled();
    finish();
    await running;
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
