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
  /** Several people at once (unknown ids left out), in far fewer requests than one each. */
  getPeople(wikidataIds: string[]): Promise<WikidataPerson[]>;
  /** Living people born 1950 or later matching the filters, best known first. */
  famousPeople(query: FamousQuery): Promise<FamousPerson[]>;
}

/** Filters for a list of famous people: Wikidata ids (Q…) for the occupation and country. */
export interface FamousQuery {
  gender: "female" | "male";
  /** Anyone with one of these occupations. */
  occupations: readonly string[];
  country?: string | undefined;
  limit: number;
}

/** Someone on Wikidata, with how many Wikipedia languages cover them (their fame). */
export interface FamousPerson {
  wikidataId: string;
  name: string;
  description: string | null;
  sitelinks: number;
  /** ISO date; null when Wikidata doesn't know. */
  birthDate: string | null;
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
  /** Their main image's file name on Commons, when Wikidata lists one. */
  image?: string | null;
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

/** Fractions of the image (0 to 1): where a card is cut from it. */
export interface CropBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Turns a photo into a card photo: cut to the card's portrait shape and resized. */
export interface ImageAdapter {
  toCard(image: Uint8Array, crop?: CropBox): Promise<{ image: Uint8Array; contentType: string }>;
}

/** A photo on Wikimedia Commons, with what its credit needs. */
export interface CommonsPhoto {
  /** The file name, as Wikidata gives it. */
  file: string;
  /** The original image, which Voter copies to its own storage. */
  url: string;
  /** The file's page on Commons. */
  pageUrl: string;
  author: string;
  licence: string;
}

/** Reads photo details from Wikimedia Commons. */
export interface CommonsAdapter {
  /** The files' details, by file name; files Commons doesn't have are left out. */
  photos(files: string[]): Promise<Map<string, CommonsPhoto>>;
}
