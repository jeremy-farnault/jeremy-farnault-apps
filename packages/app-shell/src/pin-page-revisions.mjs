#!/usr/bin/env node
// Run after `next build` by apps with `precachePages` (Noter): gives each precached page a
// revision from its own prerendered HTML, so the service worker only changes when the page
// does. The build ID is left out of the hash: it's new with every build, even of the same
// commit, and a worker that changes every build shows the update toast for nothing.
//
// At compile time the pages don't exist yet, so withJfNext writes `jf-page:<url>` as their
// revision; this replaces it in public/sw.js. A page it can't find fails the build: a worker
// shipped with a placeholder would never refresh that page.

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** The placeholder revision withJfNext gives a precached page. */
export const pagePlaceholder = (url) => `jf-page:${url}`;

/** Where Next writes a prerendered App Router page: "/" → index.html, "/a/b" → a/b.html. */
export function pageFile(url) {
  return url === "/" ? "index.html" : `${url.replace(/^\/|\/$/g, "")}.html`;
}

/** The revision of a page: its HTML without the build ID, hashed. */
export function pageRevision(html, buildId) {
  return createHash("sha256").update(html.split(buildId).join("")).digest("hex").slice(0, 16);
}

/**
 * Replaces every `jf-page:<url>` revision in a worker's source. `readPage(url)` returns the
 * page's HTML, or null when it's missing (which throws).
 */
export function pinPageRevisions(source, buildId, readPage) {
  return source.replace(/(["'])jf-page:([^"']+)\1/g, (_, quote, url) => {
    const html = readPage(url);
    if (html === null) throw new Error(`No prerendered page for ${url} (${pageFile(url)})`);
    return `${quote}${pageRevision(html, buildId)}${quote}`;
  });
}

function main() {
  const app = process.cwd();
  const next = join(app, ".next");
  const buildId = readFileSync(join(next, "BUILD_ID"), "utf8").trim();
  const swPath = join(app, "public", "sw.js");
  const source = readFileSync(swPath, "utf8");
  const pinned = pinPageRevisions(source, buildId, (url) => {
    try {
      return readFileSync(join(next, "server", "app", pageFile(url)), "utf8");
    } catch {
      return null;
    }
  });
  if (pinned === source) throw new Error("No jf-page: revision in public/sw.js");
  writeFileSync(swPath, pinned);
  console.log("Pinned the precached pages' revisions in public/sw.js");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
