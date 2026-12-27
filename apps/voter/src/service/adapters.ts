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

/** The automated nudity and CSAM check every photo passes before going live. */
export interface SafetyCheckAdapter {
  check(image: Uint8Array): Promise<SafetyVerdict>;
}

export type SafetyVerdict = { ok: true } | { ok: false; reason: string };

/** Where uploaded photos are kept. Only photos that passed the safety check get here. */
export interface PhotoStore {
  /** Stores the bytes and returns their public URL. */
  put(image: Uint8Array, contentType: string, uploaderId: string): Promise<string>;
}

/** Downloads images from other sites, such as Wikimedia, so Voter can keep its own copy. */
export interface RemoteImageAdapter {
  /** The image's bytes, or throws with a reason a person can read. */
  fetch(url: string): Promise<{ image: Uint8Array; contentType: string }>;
}

export const systemClock: Clock = { now: () => new Date() };
