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
 * surfaces, light text reads on it at about 10:1). A `-600` "Dark" twin mixes 30% of its
 * colour in (about 7:1), so the twins differ. Grey has no dark scale, so it takes the warm grey of the raised surfaces. A colour
 * outside the palette has none, and `.note-fill` falls back to a tint.
 */
export function washFor(color: string): string | undefined {
  const match = /^var\(--([a-z]+)-(200|400|600)\)$/.exec(color);
  if (!match) return undefined;
  const [, hue, level] = match;
  if (hue === "grey") return "var(--moleskine-100)";
  // A "Dark" twin takes a stronger wash, 30% of the colour, so it doesn't match its twin.
  if (level === "600") return `color-mix(in oklab, var(--${hue}-400) 30%, var(--${hue}-100))`;
  return `var(--${hue}-100)`;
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
