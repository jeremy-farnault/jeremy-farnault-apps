import type { RemoteImageAdapter } from "@/service/adapters";

/** Wikimedia asks automated clients to name themselves. */
const USER_AGENT = "Voter/1.0 (photo copies; +https://voter.jeremyfarnault.com)";
/** Waits before asking again when the site says too many requests (ms). */
const BACKOFF_MS = [2000, 5000, 10000];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Downloads an image over HTTPS, waiting and retrying when the site is busy (429). */
export const httpRemoteImages: RemoteImageAdapter = {
  async fetch(url) {
    for (let attempt = 0; ; attempt++) {
      const response = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
      const wait = BACKOFF_MS[attempt];
      if (response.status === 429 && wait !== undefined) {
        await sleep(wait);
        continue;
      }
      if (!response.ok) throw new Error(`The photo's site answered ${response.status}`);
      const contentType = response.headers.get("content-type")?.split(";")[0] ?? "";
      if (!contentType.startsWith("image/")) throw new Error("That address isn't an image");
      return { image: new Uint8Array(await response.arrayBuffer()), contentType };
    }
  },
};
