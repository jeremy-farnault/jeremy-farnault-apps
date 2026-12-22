/** The pools Voter keeps. Every approved person with a matching profile gets an entry. */
export const POOLS = [{ slug: "mixed", name: "Mixed" }] as const;

export type PoolSlug = (typeof POOLS)[number]["slug"];
