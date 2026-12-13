import { beforeEach, describe, expect, it, vi } from "vitest";

const send = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@aws-sdk/client-s3", () => ({
  S3Client: class {
    send = send;
  },
  PutObjectCommand: class {
    constructor(readonly input: unknown) {}
  },
  DeleteObjectCommand: class {
    constructor(readonly input: { Key: string }) {}
  },
}));
vi.mock("@aws-sdk/s3-request-presigner", () => ({
  getSignedUrl: async (_client: unknown, command: { input: unknown }) =>
    `https://signed.example/${JSON.stringify(command.input)}`,
}));

const { deleteObjects, newKey, ownsKey, presignImageUpload } = await import("./storage");

beforeEach(() => send.mockReset());

describe("newKey", () => {
  it("is unique and in the user's folder, whatever the file was called", () => {
    const a = newKey("classer", "u1", "image/jpeg");
    const b = newKey("classer", "u1", "image/jpeg");
    expect(a).toMatch(/^classer\/u1\/[0-9a-f-]{36}\.jpg$/);
    expect(a).not.toBe(b);
  });
});

describe("ownsKey", () => {
  it("accepts only the user's folder of the app", () => {
    expect(ownsKey("classer", "u1", "classer/u1/x.jpg")).toBe(true);
    expect(ownsKey("classer", "u1", "classer/u2/x.jpg")).toBe(false);
    expect(ownsKey("classer", "u1", "journaler/u1/x.jpg")).toBe(false);
    expect(ownsKey("classer", "u1", "classer/u1/../u2/x.jpg")).toBe(false);
  });
});

describe("presignImageUpload", () => {
  it("signs the type and size into the link", async () => {
    const { key, url } = await presignImageUpload("classer", "u1", {
      contentType: "image/png",
      size: 1234,
    });
    expect(key).toMatch(/^classer\/u1\/.+\.png$/);
    expect(url).toContain('"ContentType":"image/png"');
    expect(url).toContain('"ContentLength":1234');
  });

  it("refuses files that aren't images or are too large, with a message for the user", async () => {
    await expect(
      presignImageUpload("classer", "u1", { contentType: "text/html", size: 10 })
    ).rejects.toThrow("Choose a JPEG");
    await expect(
      presignImageUpload("classer", "u1", { contentType: "image/jpeg", size: 50 * 1024 * 1024 })
    ).rejects.toThrow("under 10 MB");
  });
});

describe("deleteObjects", () => {
  it("deletes only the user's keys and never throws", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    send.mockRejectedValueOnce(new Error("S3 down"));
    await deleteObjects("classer", "u1", ["classer/u1/a.jpg", "classer/u2/b.jpg", null]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});
