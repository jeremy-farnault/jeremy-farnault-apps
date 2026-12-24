"use client";

import { useEffect } from "react";
import { toast } from "sonner";

// Set once Reload is pressed, so the page reloads when the new worker takes over, and only once.
let reloadRequested = false;
let reloaded = false;

/** Tells a waiting worker to take over (sw.ts listens for this message). */
export const SKIP_WAITING = { type: "SKIP_WAITING" } as const;

function offerUpdate(worker: ServiceWorker) {
  toast("A new version is ready", {
    id: "app-update",
    duration: Number.POSITIVE_INFINITY,
    action: {
      label: "Reload",
      onClick: () => {
        reloadRequested = true;
        worker.postMessage(SKIP_WAITING);
      },
    },
  });
}

/**
 * Registers the app's service worker (public/sw.js, built by Serwist). A new build's worker
 * waits instead of taking over the open page, which could be running the old build's code:
 * a toast offers to reload, and the page reloads once the new worker is in control. An app left
 * open checks for a new build whenever it comes back to the foreground.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const sw = navigator.serviceWorker;

    const onControllerChange = () => {
      if (!reloadRequested || reloaded) return;
      reloaded = true;
      window.location.reload();
    };
    sw.addEventListener("controllerchange", onControllerChange);

    let registration: ServiceWorkerRegistration | undefined;
    const onVisible = () => {
      if (document.visibilityState === "visible") void registration?.update().catch(() => {});
    };
    document.addEventListener("visibilitychange", onVisible);

    sw.register("/sw.js").then((reg) => {
      registration = reg;
      // A worker already waiting from an earlier visit.
      if (reg.waiting && sw.controller) offerUpdate(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const worker = reg.installing;
        worker?.addEventListener("statechange", () => {
          // With no controller this is the first install, not an update: nothing to offer.
          if (worker.state === "installed" && sw.controller) offerUpdate(worker);
        });
      });
    });

    return () => {
      sw.removeEventListener("controllerchange", onControllerChange);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return null;
}
