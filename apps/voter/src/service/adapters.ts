/**
 * The outside world, as the Voter service sees it. Each one is injected, so tests swap in
 * fakes and the service never calls the network itself.
 */

export interface Clock {
  now(): Date;
}

/** Public figures' data, looked up when a person is suggested. */
export interface WikidataAdapter {
  search(query: string): Promise<WikidataMatch[]>;
  getPerson(wikidataId: string): Promise<WikidataPerson | null>;
}

export interface WikidataMatch {
  wikidataId: string;
  name: string;
  /** Wikidata's one-line description, e.g. "Australian actress". */
  description: string | null;
}

export interface WikidataPerson {
  wikidataId: string;
  name: string;
  /** Whether the entry is a human (instance of Q5), not a band, a character or a film. */
  isHuman: boolean;
  /** Lowercase label: "female", "male", … */
  gender: string | null;
  countries: string[];
  occupations: string[];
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
