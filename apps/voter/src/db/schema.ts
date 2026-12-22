// Voter's tables. They live in Voter's own Neon project, never in the shared @jf/db schema,
// so the app can leave the monorepo at launch with its data untouched. Domain tables arrive
// with the tickets that need them (people, photos, pools, entries, votes).
export {};
