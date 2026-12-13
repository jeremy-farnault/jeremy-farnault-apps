"use client";

import { useEffect } from "react";
import { TIME_ZONE_COOKIE } from "../lib/dates";

const ONE_YEAR = 60 * 60 * 24 * 365;

/**
 * Writes the browser's time zone to a cookie, so server pages can tell the user's day
 * (`getTimeZone` in `@jf/auth/settings`). Rendered by `AppShell`, so every app has it.
 */
export function TimeZoneCookie() {
  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!zone || document.cookie.includes(`${TIME_ZONE_COOKIE}=${encodeURIComponent(zone)}`)) {
      return;
    }
    document.cookie = `${TIME_ZONE_COOKIE}=${encodeURIComponent(zone)}; path=/; max-age=${ONE_YEAR}; samesite=lax`;
  }, []);
  return null;
}
