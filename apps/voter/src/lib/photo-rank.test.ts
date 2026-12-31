import type { PhotoCandidate } from "@/service/adapters";
import { describe, expect, it } from "vitest";
import { MIN_SHORT_SIDE, allowedLicence, candidateScore, rankCandidates } from "./photo-rank";

const now = new Date("2026-12-31T00:00:00Z");
const candidate = (overrides: Partial<PhotoCandidate> = {}): PhotoCandidate => ({
  source: "commons",
  sourceId: "1",
  url: "https://upload.wikimedia.org/a.jpg",
  imageUrl: "https://upload.wikimedia.org/a-1280.jpg",
  previewUrl: "https://upload.wikimedia.org/a-500.jpg",
  width: 2000,
  height: 3000,
  takenAt: "2025-06-01",
  title: "Anna at Cannes",
  author: "A",
  licence: { name: "CC BY-SA 4.0", url: null },
  pageUrl: "https://commons.wikimedia.org/wiki/File:a.jpg",
  ...overrides,
});

describe("allowedLicence", () => {
  it("allows BY, BY-SA, CC0 and public domain, in any version", () => {
    for (const name of [
      "CC BY 2.0",
      "CC BY-SA 4.0",
      "cc-by-sa-3.0",
      "CC0",
      "Public domain",
      "CC BY",
    ]) {
      expect(allowedLicence(name), name).toBe(true);
    }
  });

  it("refuses non-commercial, no-derivatives and other licences", () => {
    for (const name of [
      "CC BY-NC 2.0",
      "CC BY-ND 4.0",
      "CC BY-NC-SA 2.0",
      "GFDL",
      "All rights reserved",
      "",
    ]) {
      expect(allowedLicence(name), name).toBe(false);
    }
  });
});

describe("candidate ranking", () => {
  it("drops photos too small for a card", () => {
    expect(candidateScore(candidate({ width: MIN_SHORT_SIDE - 1, height: 2000 }), now)).toBeNull();
  });

  it("puts large, portrait, recent photos of one person first", () => {
    const best = candidate({ sourceId: "best" });
    const landscape = candidate({ sourceId: "landscape", width: 3000, height: 2000 });
    const old = candidate({ sourceId: "old", takenAt: "2005-01-01" });
    const small = candidate({ sourceId: "small", width: 700, height: 1000 });
    const group = candidate({ sourceId: "group", title: "Anna with the cast" });

    const order = rankCandidates([group, small, old, landscape, best], now).map((c) => c.sourceId);

    expect(order[0]).toBe("best");
    expect(order.at(-1)).toBe("group");
    expect(order.indexOf("old")).toBeGreaterThan(0);
    expect(order.indexOf("landscape")).toBeGreaterThan(0);
  });
});
