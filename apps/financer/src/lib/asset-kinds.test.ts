import { describe, expect, it } from "vitest";
import { storedAssetValue, toAssetKind } from "./asset-kinds";

describe("storedAssetValue", () => {
  it("stores an asset's amount as typed", () => {
    expect(storedAssetValue("asset", "1200.50")).toBe("1200.50");
  });

  it("stores a debt's amount negative", () => {
    expect(storedAssetValue("debt", "2000000")).toBe("-2000000");
  });

  it("stores a zero debt as zero, without a minus", () => {
    expect(storedAssetValue("debt", "0")).toBe("0");
  });

  it("trims the input", () => {
    expect(storedAssetValue("debt", " 300 ")).toBe("-300");
  });

  it.each(["asset", "debt"] as const)("refuses a negative amount on %s", (kind) => {
    expect(() => storedAssetValue(kind, "-5")).toThrow("Value must be a valid number");
  });

  it.each(["", "  ", "abc"])("refuses %j", (input) => {
    expect(() => storedAssetValue("asset", input)).toThrow("Value must be a valid number");
  });
});

describe("toAssetKind", () => {
  it("keeps a known kind and treats anything else as an asset", () => {
    expect(toAssetKind("debt")).toBe("debt");
    expect(toAssetKind("asset")).toBe("asset");
    expect(toAssetKind("holdings")).toBe("asset");
  });
});
