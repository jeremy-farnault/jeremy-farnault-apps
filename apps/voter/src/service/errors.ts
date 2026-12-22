/** A request the Voter service refuses: stale matchups, unknown people, broken rules. */
export class VoterError extends Error {
  constructor(
    readonly code: "unknown_pool" | "invalid_matchup" | "rate_limited",
    message: string
  ) {
    super(message);
    this.name = "VoterError";
  }
}
