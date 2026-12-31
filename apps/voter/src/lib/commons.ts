import type { PhotoCandidate, PhotoCandidateSource } from "@/service/adapters";

const WIKIDATA = "https://www.wikidata.org/w/api.php";
const COMMONS = "https://commons.wikimedia.org/w/api.php";
// Wikimedia asks automated clients to name themselves.
const USER_AGENT = "Voter/1.0 (photo picker; +https://voter.jeremyfarnault.com)";
const BACKOFF_MS = [2000, 5000];
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A Wikimedia API call, waiting and retrying when it says too many requests. */
async function call<T>(api: string, params: Record<string, string>): Promise<T> {
  const url = new URL(api);
  for (const [k, v] of Object.entries({ ...params, format: "json", origin: "*" })) {
    url.searchParams.set(k, v);
  }
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
    const wait = BACKOFF_MS[attempt];
    if (response.status === 429 && wait !== undefined) {
      await sleep(wait);
      continue;
    }
    if (!response.ok) throw new Error(`Wikimedia answered ${response.status}`);
    const body = (await response.json()) as T & { error?: { info?: string } };
    // A busy Wikimedia can answer 200 with an error: it isn't "no photos".
    if (body.error) throw new Error(`Wikimedia: ${body.error.info ?? "error"}`);
    return body;
  }
}

interface ImageInfo {
  url: string;
  thumburl?: string;
  width: number;
  height: number;
  mime: string;
  descriptionurl: string;
  extmetadata?: Record<string, { value?: string }>;
}
interface Page {
  pageid?: number;
  title: string;
  imageinfo?: ImageInfo[];
}

const strip = (html: string) =>
  html
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

/** A Commons file as a candidate, or null when it isn't a JPEG or PNG photo. */
function toCandidate(page: Page): PhotoCandidate | null {
  const info = page.imageinfo?.[0];
  if (!info || !/^image\/(jpeg|png)$/.test(info.mime)) return null;
  const meta = (key: string) => strip(info.extmetadata?.[key]?.value ?? "");
  const taken = /\d{4}(-\d{2}-\d{2})?/.exec(meta("DateTimeOriginal"))?.[0] ?? null;
  // A 500 px thumbnail: one of the widths Wikimedia serves.
  const previewUrl = info.thumburl?.replace(/\/\d+px-/, "/500px-") ?? info.url;
  return {
    source: "commons",
    sourceId: String(page.pageid ?? page.title),
    url: info.url,
    imageUrl: info.thumburl ?? info.url,
    previewUrl,
    width: info.width,
    height: info.height,
    takenAt: taken ? (taken.length === 4 ? `${taken}-01-01` : taken) : null,
    title: meta("ObjectName") || page.title.replace(/^File:/, "").replace(/\.\w+$/, ""),
    author: meta("Artist") || "Unknown author",
    licence: { name: meta("LicenseShortName"), url: meta("LicenseUrl") || null },
    pageUrl: info.descriptionurl,
  };
}

const IMAGE_INFO = {
  prop: "imageinfo",
  iiprop: "url|size|mime|extmetadata",
  iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist|DateTimeOriginal|ObjectName",
  // A large thumbnail to crop from: 1280 is one of the widths Wikimedia serves.
  iiurlwidth: "1280",
};

/**
 * A person's photos on Wikimedia Commons: the files in their Commons category (the category
 * itself, not its subcategories) and their main Wikidata image.
 */
export const commonsSource: PhotoCandidateSource = {
  name: "Wikimedia Commons",
  async candidates({ wikidataId }) {
    const { entities } = await call<{
      entities: Record<
        string,
        { claims?: Record<string, { mainsnak?: { datavalue?: { value?: unknown } } }[]> }
      >;
    }>(WIKIDATA, { action: "wbgetentities", ids: wikidataId, props: "claims" });
    const claims = entities[wikidataId]?.claims ?? {};
    const value = (p: string) => claims[p]?.[0]?.mainsnak?.datavalue?.value;
    const category = typeof value("P373") === "string" ? (value("P373") as string) : null;
    const mainImage = typeof value("P18") === "string" ? (value("P18") as string) : null;

    const pages: Page[] = [];
    const filesIn = async (title: string, limit: number) => {
      const result = await call<{ query?: { pages?: Record<string, Page> } }>(COMMONS, {
        action: "query",
        generator: "categorymembers",
        gcmtitle: title,
        gcmtype: "file",
        gcmlimit: String(limit),
        ...IMAGE_INFO,
      });
      return Object.values(result.query?.pages ?? {});
    };
    if (category) {
      // Most photos of a famous person sit in subcategories ("… in 2019", "… at Cannes
      // 2023"): the newest few, read one at a time so Wikimedia isn't hit with a burst.
      const [direct, subcats] = await Promise.all([
        filesIn(`Category:${category}`, 40),
        call<{ query?: { categorymembers?: { title: string }[] } }>(COMMONS, {
          action: "query",
          list: "categorymembers",
          cmtitle: `Category:${category}`,
          cmtype: "subcat",
          cmlimit: "100",
        }),
      ]);
      pages.push(...direct);
      for (const title of newestSubcategories(subcats.query?.categorymembers ?? [], category)) {
        pages.push(...(await filesIn(title, 30)));
      }
    }
    if (mainImage && !pages.some((p) => p.title === `File:${mainImage}`)) {
      const result = await call<{ query?: { pages?: Record<string, Page> } }>(COMMONS, {
        action: "query",
        titles: `File:${mainImage}`,
        ...IMAGE_INFO,
      });
      pages.push(...Object.values(result.query?.pages ?? {}));
    }
    const seen = new Set<string>();
    return pages
      .filter((p) => !seen.has(p.title) && seen.add(p.title))
      .flatMap((p) => toCandidate(p) ?? []);
  },
};

/** How many of a person's subcategories are read. */
const SUBCATEGORIES_READ = 8;

/**
 * The person's own dated subcategories, newest year first: "Category:Anna in 2023" or
 * "Category:Anna at the 2019 Cannes Film Festival", not "Category:Films with Anna".
 */
export function newestSubcategories(subcats: { title: string }[], category: string): string[] {
  const own = `Category:${category}`.toLowerCase();
  return subcats
    .map((c) => ({ title: c.title, year: Number(/\b(19|20)\d{2}\b/.exec(c.title)?.[0] ?? 0) }))
    .filter((c) => c.title.toLowerCase().startsWith(own) && c.year > 0)
    .sort((a, b) => b.year - a.year)
    .slice(0, SUBCATEGORIES_READ)
    .map((c) => c.title);
}
