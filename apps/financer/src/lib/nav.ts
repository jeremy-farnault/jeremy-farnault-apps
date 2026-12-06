/**
 * Financer's navigation: three areas, each with its own sub-views, kept in the URL as
 * `?view=<area>&sub=<sub>`. Links from before the areas (`?view=spending`,
 * `?view=overview&sub=global`…) resolve to their new place.
 */

export const AREAS = ["month", "trends", "portfolio"] as const;
export type Area = (typeof AREAS)[number];

export const AREA_SUBS = {
  month: ["spending", "income", "assets"],
  trends: ["all", "spending", "assets", "income", "insights"],
  portfolio: ["allocation", "performance"],
} as const satisfies Record<Area, readonly string[]>;

export type Sub<A extends Area = Area> = (typeof AREA_SUBS)[A][number];

export type Nav =
  | { area: "month"; sub: Sub<"month"> }
  | { area: "trends"; sub: Sub<"trends"> }
  | { area: "portfolio"; sub: Sub<"portfolio"> };

/** The views before the areas, and where each one lives now. */
const OLD_VIEWS: Record<string, (sub: string | undefined) => Nav> = {
  spending: () => ({ area: "month", sub: "spending" }),
  income: () => ({ area: "month", sub: "income" }),
  assets: () => ({ area: "month", sub: "assets" }),
  // Overview's sub-views were global, spending, assets and income.
  overview: (sub) => ({
    area: "trends",
    sub: sub === "spending" || sub === "assets" || sub === "income" ? sub : "all",
  }),
  insights: () => ({ area: "trends", sub: "insights" }),
};

function isArea(value: string | undefined): value is Area {
  return AREAS.includes(value as Area);
}

/** The area's sub-view named in the URL, or its first one when the URL names none it has. */
function subOf<A extends Area>(area: A, sub: string | undefined): Sub<A> {
  const subs: readonly string[] = AREA_SUBS[area];
  return (sub !== undefined && subs.includes(sub) ? sub : subs[0]) as Sub<A>;
}

/**
 * Where the URL's `view` and `sub` point. `moved` is true for a link from before the areas, so
 * the page can rewrite the URL to its new form.
 */
export function resolveNav(
  view: string | undefined,
  sub: string | undefined
): Nav & { moved: boolean } {
  const old = view !== undefined ? OLD_VIEWS[view] : undefined;
  if (old) return { ...old(sub), moved: true };
  const area: Area = isArea(view) ? view : "month";
  return { ...({ area, sub: subOf(area, sub) } as Nav), moved: false };
}
