/** A request the Voter service refuses: stale matchups, unknown people, broken rules. */
export class VoterError extends Error {
  constructor(
    readonly code:
      | "unknown_pool"
      | "invalid_matchup"
      | "rate_limited"
      | "unknown_person"
      | "not_on_wikidata"
      | "not_a_person"
      | "minor"
      | "duplicate"
      | "age_unconfirmed"
      | "photo_limit"
      | "unsafe_photo"
      | "upload_banned"
      | "unknown_report"
      | "pool_exists"
      | "licence"
      | "invalid_photo",
    message: string
  ) {
    super(message);
    this.name = "VoterError";
  }
}
