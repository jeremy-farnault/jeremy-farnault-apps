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
  /** Living people born 1950 or later matching the filters, best known first. */
  famousPeople(query: FamousQuery): Promise<FamousPerson[]>;
}

/** Filters for a list of famous people: Wikidata ids (Q…) for the occupation and country. */
export interface FamousQuery {
  gender: "female" | "male";
  occupation: string;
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

/** A freely licensed photo of a person, found on a photo site, not yet in Voter. */
export interface PhotoCandidate {
  /** Which site it's from, e.g. "commons" or "flickr". */
  source: string;
  /** The site's own id for it, unique per source. */
  sourceId: string;
  /** The original image: how Voter recognises a photo it already has. */
  url: string;
  /** A large version (about 1280 px) to crop the card photo from. */
  imageUrl: string;
  /** A small version (about 500 px) for the picker grid. */
  previewUrl: string;
  width: number;
  height: number;
  /** ISO date it was taken, when the site knows. */
  takenAt: string | null;
  title: string;
  author: string;
  licence: { name: string; url: string | null };
  /** The photo's page on its site, credited and kept for takedowns. */
  pageUrl: string;
}

/** Finds a person's photos on one photo site. Throws when the site is down or busy. */
export interface PhotoCandidateSource {
  name: string;
  candidates(person: { wikidataId: string; name: string }): Promise<PhotoCandidate[]>;
}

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
