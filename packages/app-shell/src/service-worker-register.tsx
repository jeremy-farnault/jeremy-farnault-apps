"use client";

import { useEffect } from "react";

/** Registers the app's service worker (public/sw.js, built by Serwist). */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js");
    }
  }, []);

  return null;
}
