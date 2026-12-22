import type { CSSProperties } from "react";

// dark-mode-fixed: a stored colour (the palette's Grey), the same in both modes.
export const DEFAULT_COLOR = "var(--grey-200)";

/** The card's edge: a step darker than its fill. */
function borderFor(color: string): string {
  if (color.includes("-200)")) return color.replace("-200)", "-100)");
  if (color.includes("-600)")) return color.replace("-600)", "-800)");
  return color.replace("-400)", "-600)");
}

/**
 * The card's fill in dark mode: its colour's deep wash, the scale's `-100` (made for dark
 * surfaces, light text reads on it at about 10:1). A colour and its `-600` "Dark" twin share
 * one. Grey has no dark scale, so it takes the warm grey of the raised surfaces. A colour
 * outside the palette has none, and `.note-fill` falls back to a tint.
 */
export function washFor(color: string): string | undefined {
  const hue = /^var\(--([a-z]+)-(?:200|400|600)\)$/.exec(color)?.[1];
  if (hue === "grey") return "var(--moleskine-100)";
  return hue ? `var(--${hue}-100)` : undefined;
}

/** The custom properties `.note-fill` (app/globals.css) draws a note or folder card with. */
export function noteFillStyle(color: string): CSSProperties {
  const wash = washFor(color);
  return {
    "--note-fill": color,
    "--note-border": borderFor(color),
    ...(wash && { "--note-wash": wash }),
  } as CSSProperties;
}
