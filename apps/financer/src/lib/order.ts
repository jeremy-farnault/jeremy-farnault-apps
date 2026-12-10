/**
 * Financer's lists show A→Z by name. Colours must not move when they're re-sorted, so an item
 * without a colour of its own gets the palette colour of its creation position first.
 */

/** A→Z by name, ignoring case and accents ("Épargne" sits with "epargne"). */
export function byName(a: { name: string }, b: { name: string }): number {
  return a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true });
}

/**
 * Gives each item without a colour the palette's colour for its creation position (as the
 * lists coloured them when they showed in creation order), then sorts the items by name.
 */
export function colouredByName<T extends { name: string; color: string | null; createdAt: Date }>(
  items: T[],
  palette: readonly string[],
  fallback: string
): (Omit<T, "createdAt" | "color"> & { color: string })[] {
  return [...items]
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .map(({ createdAt: _, color, ...item }, index) => ({
      ...item,
      color: color ?? palette[index % palette.length] ?? fallback,
    }))
    .sort(byName);
}
