"use client";

import { useEffect } from "react";
import { toast } from "sonner";

// Set once Reload is pressed, so the page reloads when the new worker takes over, and only once.
let reloadRequested = false;
let reloaded = false;

/** Tells a waiting worker to take over (sw.ts listens for this message). */
export const SKIP_WAITING = { type: "SKIP_WAITING" } as const;

/**
 * How long after the page loads a new version is still taken without asking: the browser
 * checks for one as the page opens, and usually finds it within a second or two.
 */
export const QUIET_UPDATE_MS = 10_000;

/**
 * How to take a new version: quietly (reload at once) when the app has only just opened and
 * nothing was touched yet, so there's nothing to lose; otherwise the toast, so a page in use
 * is never reloaded under the person using it.
 */
export function updateMode(sinceLoadMs: number, touched: boolean): "quiet" | "ask" {
  return !touched && sinceLoadMs < QUIET_UPDATE_MS ? "quiet" : "ask";
}

function takeUpdate(worker: ServiceWorker) {
  reloadRequested = true;
  worker.postMessage(SKIP_WAITING);
}

function offerUpdate(worker: ServiceWorker) {
  toast("A new version is ready", {
    id: "app-update",
    duration: Number.POSITIVE_INFINITY,
    action: {
      label: "Reload",
      onClick: () => takeUpdate(worker),
    },
  });
}

/**
 * Registers the app's service worker (public/sw.js, built by Serwist). A new build's worker
 * waits instead of taking over the open page, which could be running the old build's code:
 * a toast offers to reload, and the page reloads once the new worker is in control. Right after
 * the page opens, before anything is touched, it reloads without asking (`updateMode`), so a
 * version waiting from an earlier visit doesn't greet every open with the toast. An app left
 * open checks for a new build whenever it comes back to the foreground.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const sw = navigator.serviceWorker;
    const loadedAt = performance.now();
    let touched = false;
    const onTouch = () => {
      touched = true;
    };
    const touches = ["pointerdown", "keydown"] as const;
    for (const type of touches)
      window.addEventListener(type, onTouch, { capture: true, once: true });
    const onUpdate = (worker: ServiceWorker) => {
      if (updateMode(performance.now() - loadedAt, touched) === "quiet") takeUpdate(worker);
      else offerUpdate(worker);
    };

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
      if (reg.waiting && sw.controller) onUpdate(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const worker = reg.installing;
        worker?.addEventListener("statechange", () => {
          // With no controller this is the first install, not an update: nothing to offer.
          if (worker.state === "installed" && sw.controller) onUpdate(worker);
        });
      });
    });

    return () => {
      sw.removeEventListener("controllerchange", onControllerChange);
      document.removeEventListener("visibilitychange", onVisible);
      for (const type of touches) window.removeEventListener(type, onTouch, { capture: true });
    };
  }, []);

  return null;
}
