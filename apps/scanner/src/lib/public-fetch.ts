import { lookup as dnsLookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

// Scanner fetches links its users paste, and the images those pages point at. Without a
// guard, a link to localhost, the network the server runs in, or a cloud metadata address
// would be fetched from inside it (SSRF). Every request from the price reader and the image
// copy goes through publicFetch: public http(s) on the usual ports, every redirect checked
// as a new request, and bodies read with a cap.
//
// What it doesn't stop: a host whose DNS answer changes between the check and the fetch
// (DNS rebinding). Closing that means pinning the address in the HTTP client.

/** Redirects followed before giving up; shops use one or two. */
const MAX_REDIRECTS = 5;

const PRIVATE = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8], // "this network"
  ["10.0.0.0", 8],
  ["100.64.0.0", 10], // carrier-grade NAT
  ["127.0.0.0", 8],
  ["169.254.0.0", 16], // link-local, cloud metadata
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3], // multicast, reserved and broadcast
] as const) {
  PRIVATE.addSubnet(network, prefix, "ipv4");
}
for (const [network, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["64:ff9b:1::", 48], // local NAT64
  ["100::", 64], // discard
  ["2001:db8::", 32], // documentation
  ["fc00::", 7], // unique local
  ["fe80::", 10], // link-local
  ["ff00::", 8], // multicast
] as const) {
  PRIVATE.addSubnet(network, prefix, "ipv6");
}

/** The IPv4 address an IPv6 one carries (mapped `::ffff:a.b.c.d`, or NAT64 `64:ff9b::`). */
function embeddedIpv4(address: string): string | null {
  const match =
    /^(?:::ffff:|64:ff9b::)(?:(\d+\.\d+\.\d+\.\d+)|([0-9a-f]{1,4}):([0-9a-f]{1,4}))$/i.exec(
      address
    );
  if (!match) return null;
  if (match[1]) return match[1];
  const high = Number.parseInt(match[2] ?? "0", 16);
  const low = Number.parseInt(match[3] ?? "0", 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join(".");
}

/** Whether an IP address is one the server must never fetch: anything not public. */
export function isPrivateAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return PRIVATE.check(address, "ipv4");
  if (version === 6) {
    const v4 = embeddedIpv4(address);
    return v4 !== null ? PRIVATE.check(v4, "ipv4") : PRIVATE.check(address, "ipv6");
  }
  return true;
}

/** Thrown for a URL the server won't fetch. Its message is safe to show. */
export class BlockedUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BlockedUrlError";
  }
}

export type Lookup = (hostname: string) => Promise<string[]>;

const systemLookup: Lookup = async (hostname) =>
  (await dnsLookup(hostname, { all: true, verbatim: true })).map((a) => a.address);

/** Throws unless the URL is http(s) on its usual port and every address of its host is public. */
export async function assertPublicUrl(url: URL, lookup: Lookup = systemLookup): Promise<void> {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new BlockedUrlError("Not a web link");
  }
  if (url.port !== "" && url.port !== "80" && url.port !== "443") {
    throw new BlockedUrlError("Unusual port");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  let addresses: string[];
  if (isIP(host)) {
    addresses = [host];
  } else {
    try {
      addresses = await lookup(host);
    } catch {
      throw new BlockedUrlError("Unknown host");
    }
  }
  if (addresses.length === 0 || addresses.some(isPrivateAddress)) {
    throw new BlockedUrlError("Not a public address");
  }
}

/**
 * A `fetch` that only reaches public addresses. Redirects are followed by hand, each hop
 * checked like the first; the response's `url` is the last hop's.
 */
export function createPublicFetch(
  options: { fetch?: typeof fetch; lookup?: Lookup } = {}
): typeof fetch {
  const inner = options.fetch ?? fetch;
  const lookup = options.lookup ?? systemLookup;
  return (async (input: string | URL | Request, init?: RequestInit) => {
    let url = new URL(input instanceof Request ? input.url : input.toString());
    for (let hop = 0; ; hop++) {
      await assertPublicUrl(url, lookup);
      const res = await inner(url.toString(), { ...init, redirect: "manual" });
      const location = res.status >= 300 && res.status < 400 && res.headers.get("location");
      if (!location) {
        // A Response built by hand (or by a test) has no url; give it the one fetched.
        if (!res.url) Object.defineProperty(res, "url", { value: url.toString() });
        return res;
      }
      if (hop >= MAX_REDIRECTS) throw new BlockedUrlError("Too many redirects");
      await res.body?.cancel();
      url = new URL(location, url);
    }
  }) as typeof fetch;
}

/** The fetch Scanner's outbound requests use. */
export const publicFetch = createPublicFetch();

/** Thrown when a body is larger than the caller allows. */
export class TooLargeError extends Error {
  constructor() {
    super("Too large");
    this.name = "TooLargeError";
  }
}

/**
 * Reads a response body, stopping once it passes `maxBytes` (and before reading at all when
 * the declared length already does), so a huge or endless body can't fill the memory.
 */
export async function readCapped(res: Response, maxBytes: number): Promise<Uint8Array> {
  const declared = Number(res.headers.get("content-length") ?? 0);
  if (declared > maxBytes) {
    await res.body?.cancel();
    throw new TooLargeError();
  }
  if (!res.body) return new Uint8Array(0);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new TooLargeError();
    }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

/** `readCapped`, decoded as text (UTF-8, as `Response.text()` does). */
export async function readCappedText(res: Response, maxBytes: number): Promise<string> {
  return new TextDecoder().decode(await readCapped(res, maxBytes));
}
