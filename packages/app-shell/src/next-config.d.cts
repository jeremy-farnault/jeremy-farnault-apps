import type { NextConfig } from "next";

export interface JfNextOptions {
  /** More packages to transpile than the workspace ones (e.g. "recharts"). */
  transpile?: string[];
  /** The app's folder in the S3 bucket, for next/image. */
  imagesFolder?: string;
  /** The shared service worker (true), the app's own (its path, e.g. "src/sw.ts"), or none. */
  serviceWorker?: boolean | string;
  /**
   * Prerendered pages to precache (Noter: ["/"]). The app's build must run
   * `pin-page-revisions.mjs` after `next build`, which gives each its revision.
   */
  precachePages?: string[];
}

export function withJfNext(config?: NextConfig, options?: JfNextOptions): NextConfig;
