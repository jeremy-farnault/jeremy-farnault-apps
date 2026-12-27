/** How many occupations a person page shows before '+N more'. */
export const OCCUPATIONS_SHOWN = 3;

/** Splits a person's occupations into those shown at once and those behind '+N more'. */
export function splitOccupations(
  occupations: string[],
  max = OCCUPATIONS_SHOWN
): { shown: string[]; hidden: string[] } {
  return { shown: occupations.slice(0, max), hidden: occupations.slice(max) };
}
