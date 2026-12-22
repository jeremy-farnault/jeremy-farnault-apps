/**
 * The outside world, as the Voter service sees it. Each one is injected, so tests swap in
 * fakes and the service never calls the network itself.
 */

export interface Clock {
  now(): Date;
}

/** Public figures' data, looked up when a person is suggested (ticket 09). */
export interface WikidataAdapter {
  getPerson(wikidataId: string): Promise<WikidataPerson | null>;
}

export interface WikidataPerson {
  wikidataId: string;
  name: string;
  /** ISO dates; null when Wikidata doesn't know. */
  birthDate: string | null;
  deathDate: string | null;
}

/** The automated nudity and CSAM check every photo passes before going live (ticket 10). */
export interface SafetyCheckAdapter {
  check(image: Uint8Array): Promise<SafetyVerdict>;
}

export type SafetyVerdict = { ok: true } | { ok: false; reason: string };

export const systemClock: Clock = { now: () => new Date() };
