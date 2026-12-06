import { describe, expect, it } from "vitest";
import { resolveNav } from "./nav";

describe("resolveNav", () => {
  it("opens Month › Spending by default", () => {
    expect(resolveNav(undefined, undefined)).toEqual({
      area: "month",
      sub: "spending",
      moved: false,
    });
  });

  it("reads an area and one of its sub-views", () => {
    expect(resolveNav("trends", "insights")).toEqual({
      area: "trends",
      sub: "insights",
      moved: false,
    });
    expect(resolveNav("portfolio", "performance")).toEqual({
      area: "portfolio",
      sub: "performance",
      moved: false,
    });
  });

  it("keeps a sub-view the next area also has, and falls back to its first otherwise", () => {
    // Switching area keeps `sub`: Month › Income to Trends lands on Trends › Income.
    expect(resolveNav("trends", "income")).toMatchObject({ area: "trends", sub: "income" });
    expect(resolveNav("month", "allocation")).toMatchObject({ area: "month", sub: "spending" });
    expect(resolveNav("portfolio", "all")).toMatchObject({ area: "portfolio", sub: "allocation" });
  });

  it("falls back to Month for an unknown view", () => {
    expect(resolveNav("nope", "income")).toEqual({ area: "month", sub: "income", moved: false });
  });

  it("sends links from before the areas to their new place", () => {
    expect(resolveNav("spending", undefined)).toEqual({
      area: "month",
      sub: "spending",
      moved: true,
    });
    expect(resolveNav("income", undefined)).toMatchObject({ area: "month", sub: "income" });
    expect(resolveNav("assets", undefined)).toMatchObject({ area: "month", sub: "assets" });
    expect(resolveNav("insights", undefined)).toMatchObject({ area: "trends", sub: "insights" });
  });

  it("maps Overview's old sub-views, global becoming All", () => {
    expect(resolveNav("overview", undefined)).toEqual({ area: "trends", sub: "all", moved: true });
    expect(resolveNav("overview", "global")).toMatchObject({ area: "trends", sub: "all" });
    expect(resolveNav("overview", "spending")).toMatchObject({ area: "trends", sub: "spending" });
    expect(resolveNav("overview", "assets")).toMatchObject({ area: "trends", sub: "assets" });
    expect(resolveNav("overview", "income")).toMatchObject({ area: "trends", sub: "income" });
  });

  it("keeps an old Portfolio link as is", () => {
    expect(resolveNav("portfolio", undefined)).toEqual({
      area: "portfolio",
      sub: "allocation",
      moved: false,
    });
  });
});
