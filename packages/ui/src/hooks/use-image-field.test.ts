import { act, renderHook } from "@testing-library/react";
import type { ChangeEvent } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useImageField } from "./use-image-field";

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

const photo = new File(["x".repeat(100)], "image.jpg", { type: "image/jpeg" });
const pickEvent = (file: File) =>
  ({ target: { files: [file] } }) as unknown as ChangeEvent<HTMLInputElement>;
const presign = vi.fn(async () => ({ key: "classer/u1/new.jpg", url: "https://s3/upload" }));

describe("useImageField", () => {
  it("keeps the saved image when nothing changes", async () => {
    const { result } = renderHook(() => useImageField());
    act(() => result.current.reset({ key: "classer/u1/old.jpg", url: "https://s3/old.jpg" }));
    expect(result.current.previewUrl).toBe("https://s3/old.jpg");
    expect(await result.current.resolve(presign)).toEqual({
      imageKey: "classer/u1/old.jpg",
      removeImage: false,
    });
  });

  it("uploads a picked file with its type and size, and returns the new key", async () => {
    fetchMock.mockResolvedValue({ ok: true });
    const { result } = renderHook(() => useImageField());
    act(() => result.current.pick(pickEvent(photo)));
    expect(result.current.previewUrl).toBe("blob:preview");
    expect(await result.current.resolve(presign)).toEqual({
      imageKey: "classer/u1/new.jpg",
      removeImage: false,
    });
    expect(presign).toHaveBeenCalledWith({ contentType: "image/jpeg", size: 100 });
  });

  it("uploads what prepare makes of the picked file", async () => {
    fetchMock.mockResolvedValue({ ok: true });
    const { result } = renderHook(() => useImageField());
    act(() => result.current.pick(pickEvent(photo)));
    const small = new Blob(["y"], { type: "image/jpeg" });
    await result.current.resolve(presign, async () => small);
    expect(presign).toHaveBeenLastCalledWith({ contentType: "image/jpeg", size: 1 });
    expect(fetchMock).toHaveBeenLastCalledWith(
      "https://s3/upload",
      expect.objectContaining({ body: small })
    );
  });

  it("throws when the upload fails, instead of saving a key with no image", async () => {
    fetchMock.mockResolvedValue({ ok: false });
    const { result } = renderHook(() => useImageField());
    act(() => result.current.pick(pickEvent(photo)));
    await expect(result.current.resolve(presign)).rejects.toThrow("didn't upload");
  });

  it("refuses a file that isn't an image before asking for a link", async () => {
    const { result } = renderHook(() => useImageField());
    act(() =>
      result.current.pick(pickEvent(new File(["x"], "a.pdf", { type: "application/pdf" })))
    );
    await expect(result.current.resolve(presign)).rejects.toThrow("Choose a JPEG");
  });

  it("marks a removed saved image, and frees a dropped preview", async () => {
    const { result } = renderHook(() => useImageField());
    act(() => result.current.reset({ key: "k", url: "u" }));
    act(() => result.current.remove());
    expect(await result.current.resolve(presign)).toEqual({ imageKey: null, removeImage: true });
    act(() => result.current.pick(pickEvent(photo)));
    act(() => result.current.remove());
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview");
  });
});
