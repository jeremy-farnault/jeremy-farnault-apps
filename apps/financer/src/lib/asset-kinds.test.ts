import { describe, expect, it } from "vitest";
import {
  kindChangeFlipsSign,
  kindChangeRefusal,
  storedAssetValue,
  toAssetKind,
} from "./asset-kinds";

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

  it.each(["asset", "holdings", "debt"] as const)("refuses a negative amount on %s", (kind) => {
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
    expect(toAssetKind("holdings")).toBe("holdings");
    expect(toAssetKind("pension")).toBe("asset");
  });
});

describe("kindChangeFlipsSign", () => {
  it("flips between owned and owed", () => {
    expect(kindChangeFlipsSign("asset", "debt")).toBe(true);
    expect(kindChangeFlipsSign("debt", "asset")).toBe(true);
    expect(kindChangeFlipsSign("debt", "holdings")).toBe(true);
  });

  it("keeps the sign between an asset and an account with holdings", () => {
    expect(kindChangeFlipsSign("asset", "holdings")).toBe(false);
    expect(kindChangeFlipsSign("holdings", "asset")).toBe(false);
    expect(kindChangeFlipsSign("debt", "debt")).toBe(false);
  });
});

describe("kindChangeRefusal", () => {
  it.each(["asset", "debt"] as const)(
    "refuses switching an account with holdings to %s while it has any",
    (to) => {
      expect(kindChangeRefusal("holdings", to, true)).toBe(
        "Delete this account's holdings before changing its kind"
      );
    }
  );

  it("allows switching away once its holdings are gone", () => {
    expect(kindChangeRefusal("holdings", "asset", false)).toBeNull();
  });

  it("allows switching a source to an account with holdings", () => {
    expect(kindChangeRefusal("asset", "holdings", false)).toBeNull();
    expect(kindChangeRefusal("debt", "holdings", false)).toBeNull();
  });

  it("allows saving an account with holdings without changing its kind", () => {
    expect(kindChangeRefusal("holdings", "holdings", true)).toBeNull();
  });
});
