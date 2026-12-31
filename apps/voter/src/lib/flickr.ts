import type { PhotoCandidate, PhotoCandidateSource } from "@/service/adapters";

const API = "https://api.flickr.com/services/rest/";
const BACKOFF_MS = [2000, 5000];
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Flickr's licence ids Voter may use, with names the licence check knows. Never the
 * non-commercial or no-derivatives ones, nor "no known copyright restrictions", which isn't
 * a licence.
 */
export const FLICKR_LICENCES: Record<string, { name: string; url: string | null }> = {
  "4": { name: "CC BY 2.0", url: "https://creativecommons.org/licenses/by/2.0/" },
  "5": { name: "CC BY-SA 2.0", url: "https://creativecommons.org/licenses/by-sa/2.0/" },
  "8": { name: "Public domain (US government work)", url: "http://www.usa.gov/copyright.shtml" },
  "9": { name: "CC0", url: "https://creativecommons.org/publicdomain/zero/1.0/" },
  "10": { name: "Public domain", url: "https://creativecommons.org/publicdomain/mark/1.0/" },
  "11": { name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
  "12": { name: "CC BY-SA 4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/" },
};

/** A photo as flickr.photos.search returns it, with the extras Voter asks for. */
export interface FlickrPhoto {
  id: string;
  owner: string;
  title?: string;
  license?: string | number;
  ownername?: string;
  datetaken?: string;
  datetakenunknown?: string | number;
  [size: string]: unknown;
}

// Largest first: the size to crop from is the biggest at most 1600 px; the grid's is 640 px.
const LARGE = ["h", "l", "c", "z"];
const PREVIEW = ["z", "c", "l", "h"];
// The largest size Flickr reports, for the photo's real dimensions.
const BIGGEST = ["o", "k", "h", "l", "c", "z"];

const sized = (p: FlickrPhoto, order: string[]) => {
  for (const s of order) {
    const url = p[`url_${s}`];
    if (typeof url === "string") {
      return { url, width: Number(p[`width_${s}`]), height: Number(p[`height_${s}`]) };
    }
  }
  return null;
};

/** A Flickr photo as a candidate, or null when its licence or sizes don't allow it. */
export function fromFlickrPhoto(p: FlickrPhoto): PhotoCandidate | null {
  const licence = FLICKR_LICENCES[String(p.license ?? "")];
  const large = sized(p, LARGE);
  const preview = sized(p, PREVIEW);
  const biggest = sized(p, BIGGEST);
  if (!licence || !large || !preview || !biggest) return null;
  const page = `https://www.flickr.com/photos/${p.owner}/${p.id}`;
  const known = p.datetaken && String(p.datetakenunknown ?? "0") === "0";
  return {
    source: "flickr",
    sourceId: p.id,
    url: page,
    imageUrl: large.url,
    previewUrl: preview.url,
    width: biggest.width,
    height: biggest.height,
    takenAt: known ? String(p.datetaken).slice(0, 10) : null,
    title: p.title?.trim() || "Untitled",
    author: p.ownername?.trim() || "Unknown author",
    licence,
    pageUrl: page,
  };
}

/** Free-licence photos on Flickr matching the person's name, most relevant first. */
export function flickrSource(apiKey: string): PhotoCandidateSource {
  return {
    name: "Flickr",
    async candidates({ name }) {
      const url = new URL(API);
      for (const [k, v] of Object.entries({
        method: "flickr.photos.search",
        api_key: apiKey,
        text: `"${name}"`,
        license: Object.keys(FLICKR_LICENCES).join(","),
        media: "photos",
        content_types: "0",
        safe_search: "1",
        sort: "relevance",
        per_page: "60",
        extras: `license,owner_name,date_taken,${BIGGEST.map((s) => `url_${s}`).join(",")}`,
        format: "json",
        nojsoncallback: "1",
      })) {
        url.searchParams.set(k, v);
      }
      for (let attempt = 0; ; attempt++) {
        const response = await fetch(url);
        const wait = BACKOFF_MS[attempt];
        if (response.status === 429 && wait !== undefined) {
          await sleep(wait);
          continue;
        }
        if (!response.ok) throw new Error(`Flickr answered ${response.status}`);
        const body = (await response.json()) as {
          stat: string;
          message?: string;
          photos?: { photo: FlickrPhoto[] };
        };
        if (body.stat !== "ok") throw new Error(`Flickr: ${body.message ?? "error"}`);
        return (body.photos?.photo ?? []).flatMap((p) => fromFlickrPhoto(p) ?? []);
      }
    },
  };
}
