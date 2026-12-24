/// <reference lib="webworker" />
// The service worker every installable app builds (withJfNext points Serwist here): the
// precache from the build, and the default runtime caching. Noter has its own, for pushes.
import { defaultCache } from "@serwist/next/worker";
import { Serwist } from "serwist";

declare const self: ServiceWorkerGlobalScope & {
  __SW_MANIFEST: (string | { url: string; revision: string | null })[];
};

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  // A new build's worker waits for the page's Reload (ServiceWorkerRegister) instead of taking
  // over a page that runs the old build's code.
  skipWaiting: false,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: defaultCache,
});

serwist.addEventListeners();

self.addEventListener("message", (event: ExtendableMessageEvent) => {
  if ((event.data as { type?: string } | null)?.type === "SKIP_WAITING") void self.skipWaiting();
});
