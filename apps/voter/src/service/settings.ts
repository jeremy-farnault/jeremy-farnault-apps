/** Voter's tunable numbers, in one place. */
export const SETTINGS = {
  matchmaking: {
    /** Share of opponents picked at random instead of close in rating, so everyone meets. */
    randomShare: 0.2,
    /** A close opponent is drawn from this many nearest ratings. */
    nearestOpponents: 10,
  },
} as const;
