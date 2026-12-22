/**
 * A pool's membership rule over person data. Every listed condition must hold; a missing one
 * doesn't filter. An empty rule takes everyone.
 */
export interface PoolRule {
  genders?: string[];
  /** true: only people with no death date. */
  living?: boolean;
  countries?: string[];
  occupations?: string[];
}

export interface RuledPerson {
  gender: string | null;
  deathDate: string | null;
  countries: string[];
  occupations: string[];
}

export function matchesRule(person: RuledPerson, rule: PoolRule): boolean {
  if (rule.genders && !(person.gender && rule.genders.includes(person.gender))) return false;
  if (rule.living && person.deathDate !== null) return false;
  if (rule.countries && !person.countries.some((c) => rule.countries?.includes(c))) return false;
  if (rule.occupations && !person.occupations.some((o) => rule.occupations?.includes(o))) {
    return false;
  }
  return true;
}

/**
 * The pools Voter keeps. People whose gender is neither female nor male are in Mixed only,
 * until that open question is settled.
 */
export const POOLS: { slug: string; name: string; rule: PoolRule }[] = [
  { slug: "female", name: "Female", rule: { genders: ["female"] } },
  { slug: "male", name: "Male", rule: { genders: ["male"] } },
  { slug: "mixed", name: "Mixed", rule: {} },
];

export const DEFAULT_POOL = "mixed";

/** Where a pool sits in pickers and lists: the built-in pools first, then the others. */
export function poolOrder(slug: string): number {
  const index = POOLS.findIndex((p) => p.slug === slug);
  return index === -1 ? POOLS.length : index;
}

/** Whether a slug can name a new pool: lowercase words joined by dashes. */
export function isPoolSlug(slug: string): boolean {
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug);
}
