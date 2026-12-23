import { COLOR_PALETTE } from "@jf/ui";
import { describe, expect, it } from "vitest";
import { DEFAULT_COLOR, noteFillStyle, washFor } from "./note-utils";

describe("washFor", () => {
  it("gives a colour the scale's -100, and its Dark twin a stronger wash", () => {
    expect(washFor("var(--blue-400)")).toBe("var(--blue-100)");
    expect(washFor("var(--blue-600)")).toBe(
      "color-mix(in oklab, var(--blue-400) 30%, var(--blue-100))"
    );
  });

  it("gives every colour a different wash from its Dark twin", () => {
    const values = COLOR_PALETTE.map((item) => item.value);
    for (const value of values.filter((v) => v.endsWith("-600)"))) {
      expect(washFor(value)).not.toBe(washFor(value.replace("-600)", "-400)")));
    }
  });

  it("gives Grey the raised surfaces' grey, and a colour outside the palette nothing", () => {
    expect(washFor(DEFAULT_COLOR)).toBe("var(--moleskine-100)");
    expect(washFor("var(--grey-400)")).toBe("var(--moleskine-100)");
    expect(washFor("#ff0000")).toBeUndefined();
  });

  it("has a wash for every palette colour", () => {
    for (const item of COLOR_PALETTE) expect(washFor(item.value), item.label).toBeDefined();
  });
});

describe("noteFillStyle", () => {
  it("sets the fill, a darker edge and the wash", () => {
    expect(noteFillStyle("var(--teal-400)")).toEqual({
      "--note-fill": "var(--teal-400)",
      "--note-border": "var(--teal-600)",
      "--note-wash": "var(--teal-100)",
    });
  });
});
