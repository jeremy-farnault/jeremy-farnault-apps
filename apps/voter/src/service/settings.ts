/** Voter's tunable numbers, in one place. */
export const SETTINGS = {
  matchmaking: {
    /** Share of opponents picked at random instead of close in rating, so everyone meets. */
    randomShare: 0.2,
    /** A close opponent is drawn from this many nearest ratings. */
    nearestOpponents: 10,
  },
  people: {
    /** Nobody younger than this is ever ranked. */
    minimumAge: 18,
  },
  photos: {
    /** Photos one user may add to one person. */
    perPersonPerUser: 3,
    /** A user loses upload rights once this many of their photos have been removed. */
    removalsBeforeBan: 3,
  },
  anonymous: {
    /** Votes and skips an anonymous device may make per minute. */
    actionsPerMinute: 30,
  },
  leaderboard: {
    /**
     * Below this many votes in a pool, a person's place is still settling: they're ranked,
     * with a "few votes" mark.
     */
    settledVotes: 10,
    /** Rank by rating minus this many deviations, so a lucky start doesn't top the list. */
    deviationPenalty: 2,
    /** Trends compare with the positions this many days ago. */
    trendDays: 7,
  },
} as const;
