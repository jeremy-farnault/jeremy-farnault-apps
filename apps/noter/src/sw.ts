/// <reference lib="webworker" />
import { defaultCache } from "@serwist/next/worker";
import { NetworkOnly, type RuntimeCaching, Serwist } from "serwist";
import { NoterLocalDb } from "./lib/local/db";
import { isReminderSettledLocally } from "./lib/local/push-guard";
import { parseView } from "./lib/local/view";

declare const self: ServiceWorkerGlobalScope & {
  __SW_MANIFEST: (string | { url: string; revision: string | null })[];
};

// Every Noter page is the same static shell (Local First ticket 10): the client reads the path
// and shows the view. So a navigation to any of them is answered with the precached `/`, at
// once and offline, and the shell renders the note, folder or archive from the device's store.
// Other pages (the changelog) keep Serwist's defaults.
const SHELL = "/";

const noterRoutes: RuntimeCaching[] = [
  // The API is never answered from a cache: offline, a sync fails fast instead of reading stale
  // data. The device's store is the cache.
  {
    matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith("/api/"),
    handler: new NetworkOnly(),
  },
  {
    matcher: ({ request, url, sameOrigin }) =>
      sameOrigin && request.mode === "navigate" && parseView(url.pathname) !== null,
    handler: async ({ request }) => (await serwist.matchPrecache(SHELL)) ?? fetch(request),
  },
];

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  // A new build's worker waits for the page's Reload (ServiceWorkerRegister) instead of taking
  // over a page that runs the old build's code.
  skipWaiting: false,
  clientsClaim: true,
  // Pages come from the precache, so preloading them from the network is wasted.
  navigationPreload: false,
  // Serwist matches in order: Noter's routes before the defaults.
  runtimeCaching: [...noterRoutes, ...defaultCache],
});

serwist.addEventListeners();

self.addEventListener("message", (event: ExtendableMessageEvent) => {
  if ((event.data as { type?: string } | null)?.type === "SKIP_WAITING") void self.skipWaiting();
});

/**
 * Whether the device already deleted or completed this reminder offline, with the change still
 * waiting to reach the server (ticket 21). Fails open: any error means "notify".
 */
async function settledLocally(reminderId?: string, noteId?: string): Promise<boolean> {
  const db = new NoterLocalDb();
  try {
    return await isReminderSettledLocally(db, reminderId, noteId);
  } catch (err) {
    console.warn("[SW] Couldn't read the device's store, notifying anyway:", err);
    return false;
  } finally {
    db.close();
  }
}

self.addEventListener("push", (event: PushEvent) => {
  event.waitUntil(
    (async () => {
      try {
        const data = event.data?.json() as {
          title?: string;
          body?: string;
          url?: string;
          reminderId?: string;
          noteId?: string;
        };
        const title = data?.title ?? "Reminder";
        const body = data?.body ?? "";
        const url = data?.url ?? "/";
        const tag = data?.reminderId ? `reminder-${data.reminderId}` : undefined;
        // Out of date here (deleted or done offline, not yet on the server): shown silently and
        // closed at once. Still shown, because a push that shows nothing can cost the
        // subscription (iOS revokes it).
        const settled = tag !== undefined && (await settledLocally(data.reminderId, data.noteId));

        await self.registration.showNotification(title, {
          body,
          icon: "/icons/icon-192x192.png",
          data: { url },
          // A tag replaces the reminder's previous notification (a repeat): renotify keeps the alert.
          ...(tag ? { tag, renotify: !settled } : {}),
          ...(settled ? { silent: true } : {}),
        });
        if (settled) {
          for (const shown of await self.registration.getNotifications({ tag })) shown.close();
          return;
        }

        const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
        for (const client of clients) {
          client.postMessage({ type: "REMINDER_RECEIVED" });
        }
      } catch (err) {
        console.error("[SW] Failed to handle push event:", err);
      }
    })()
  );
});

self.addEventListener("notificationclick", (event: NotificationEvent) => {
  event.notification.close();
  const url: string = (event.notification.data as { url?: string })?.url ?? "/";

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of windowClients) {
        if (client.url.endsWith(url) && "focus" in client) {
          await client.focus();
          return;
        }
      }
      await self.clients.openWindow(url);
    })()
  );
});
