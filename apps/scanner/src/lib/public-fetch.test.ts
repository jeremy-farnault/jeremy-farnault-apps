import { describe, expect, it, vi } from "vitest";
import {
  BlockedUrlError,
  TooLargeError,
  createPublicFetch,
  isPrivateAddress,
  readCapped,
} from "./public-fetch";

describe("isPrivateAddress", () => {
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.20.0.1",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "255.255.255.255",
    "::1",
    "::",
    "fd00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "64:ff9b::a9fe:a9fe",
    "not an address",
  ])("refuses %s", (address) => {
    expect(isPrivateAddress(address)).toBe(true);
  });

  it.each(["93.184.216.34", "8.8.8.8", "2606:4700::6810:84e5", "::ffff:8.8.8.8"])(
    "allows %s",
    (address) => {
      expect(isPrivateAddress(address)).toBe(false);
    }
  );
});

/** A fake network: each URL answers with the given response, every host is public. */
function network(routes: Record<string, () => Response>, addresses: Record<string, string[]> = {}) {
  const requested: string[] = [];
  const inner = vi.fn(async (input: string | URL | Request) => {
    const url = input.toString();
    requested.push(url);
    const route = routes[url];
    if (!route) throw new Error(`Unexpected fetch ${url}`);
    return route();
  }) as unknown as typeof fetch;
  const lookup = async (host: string) => addresses[host] ?? ["93.184.216.34"];
  return { fetch: createPublicFetch({ fetch: inner, lookup }), requested };
}

const redirect = (to: string) => () =>
  new Response(null, { status: 302, headers: { location: to } });

describe("createPublicFetch", () => {
  it("fetches a public page and reports its URL", async () => {
    const net = network({ "https://shop.example/p": () => new Response("ok") });
    const res = await net.fetch("https://shop.example/p");
    expect(await res.text()).toBe("ok");
    expect(res.url).toBe("https://shop.example/p");
  });

  it.each([
    "http://127.0.0.1/",
    "http://169.254.169.254/latest/meta-data",
    "http://[::1]/",
    "http://localhost/",
    "ftp://shop.example/",
    "https://shop.example:8080/",
  ])("refuses %s before fetching", async (url) => {
    const net = network({}, { localhost: ["127.0.0.1"] });
    await expect(net.fetch(url)).rejects.toBeInstanceOf(BlockedUrlError);
    expect(net.requested).toEqual([]);
  });

  it("refuses a host with any private address", async () => {
    const net = network({}, { "mixed.example": ["93.184.216.34", "10.0.0.5"] });
    await expect(net.fetch("https://mixed.example/")).rejects.toBeInstanceOf(BlockedUrlError);
  });

  it("follows redirects, checking every hop", async () => {
    const net = network({
      "https://shop.example/a": redirect("/b"),
      "https://shop.example/b": redirect("https://cdn.example/c"),
      "https://cdn.example/c": () => new Response("done"),
    });
    const res = await net.fetch("https://shop.example/a");
    expect(await res.text()).toBe("done");
    expect(res.url).toBe("https://cdn.example/c");
  });

  it("refuses a redirect to a private address", async () => {
    const net = network({ "https://shop.example/a": redirect("http://10.0.0.1/admin") });
    await expect(net.fetch("https://shop.example/a")).rejects.toBeInstanceOf(BlockedUrlError);
    expect(net.requested).toEqual(["https://shop.example/a"]);
  });

  it("gives up on a redirect loop", async () => {
    const net = network({ "https://shop.example/a": redirect("/a") });
    await expect(net.fetch("https://shop.example/a")).rejects.toThrow("Too many redirects");
  });
});

describe("readCapped", () => {
  it("reads a body under the cap", async () => {
    const body = await readCapped(new Response("hello"), 10);
    expect(new TextDecoder().decode(body)).toBe("hello");
  });

  it("refuses a body over the cap, declared or not", async () => {
    await expect(readCapped(new Response("x".repeat(11)), 10)).rejects.toBeInstanceOf(
      TooLargeError
    );
    const declared = new Response("x", { headers: { "content-length": "999" } });
    await expect(readCapped(declared, 10)).rejects.toBeInstanceOf(TooLargeError);
  });
});
