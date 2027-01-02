import type { CommonsAdapter, CommonsPhoto } from "@/service/adapters";

const API = "https://commons.wikimedia.org/w/api.php";
// Wikimedia asks automated clients to name themselves.
const USER_AGENT = "Voter/1.0 (photo credits; +https://voter.jeremyfarnault.com)";
const BACKOFF_MS = [2000, 5000];

const strip = (html: string) =>
  html
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

interface Page {
  title: string;
  missing?: string;
  imageinfo?: {
    url: string;
    descriptionurl: string;
    extmetadata?: Record<string, { value?: string }>;
  }[];
}

/** Commons photos' originals and credits, 50 files a request. */
export const commonsPhotos: CommonsAdapter = {
  async photos(files) {
    const found = new Map<string, CommonsPhoto>();
    const unique = [...new Set(files)];
    for (let i = 0; i < unique.length; i += 50) {
      const batch = unique.slice(i, i + 50);
      const url = new URL(API);
      for (const [k, v] of Object.entries({
        action: "query",
        titles: batch.map((f) => `File:${f}`).join("|"),
        prop: "imageinfo",
        iiprop: "url|extmetadata",
        iiextmetadatafilter: "Artist|LicenseShortName",
        format: "json",
        origin: "*",
      })) {
        url.searchParams.set(k, v);
      }
      let body: {
        query?: { pages?: Record<string, Page>; normalized?: { from: string; to: string }[] };
      } = {};
      for (let attempt = 0; ; attempt++) {
        const response = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
        const wait = BACKOFF_MS[attempt];
        if (response.status === 429 && wait !== undefined) {
          await new Promise((resolve) => setTimeout(resolve, wait));
          continue;
        }
        if (!response.ok) throw new Error(`Commons answered ${response.status}`);
        body = await response.json();
        break;
      }
      // Commons answers with its own spelling of each title ("_" becomes " "…): map it back.
      const asked = new Map(batch.map((f) => [`File:${f}`, f]));
      for (const n of body.query?.normalized ?? []) {
        const file = asked.get(n.from);
        if (file) asked.set(n.to, file);
      }
      for (const page of Object.values(body.query?.pages ?? {})) {
        const info = page.imageinfo?.[0];
        const file = asked.get(page.title);
        if (!info || !file || page.missing !== undefined) continue;
        const meta = (key: string) => strip(info.extmetadata?.[key]?.value ?? "");
        found.set(file, {
          file,
          url: info.url,
          pageUrl: info.descriptionurl,
          author: meta("Artist") || "Unknown author",
          licence: meta("LicenseShortName") || "see Commons",
        });
      }
    }
    return found;
  },
};
