import type { NextConfig } from "next";

export interface JfNextOptions {
  /** More packages to transpile than the workspace ones (e.g. "recharts"). */
  transpile?: string[];
  /** The app's folder in the S3 bucket, for next/image. */
  imagesFolder?: string;
  /** The shared service worker (true), the app's own (its path, e.g. "src/sw.ts"), or none. */
  serviceWorker?: boolean | string;
  /** Prerendered pages to precache, under a revision new with every build (Noter: ["/"]). */
  precachePages?: string[];
}

export function withJfNext(config?: NextConfig, options?: JfNextOptions): NextConfig;
