"use client";

import { createContext, useContext } from "react";

// The user's time zone (from the cookie their browser writes), set once by the protected
// layout. Server and browser render days and times in it, so they never disagree.
const TimeZoneContext = createContext<string | undefined>(undefined);

export const TimeZoneProvider = TimeZoneContext.Provider;

/** The user's time zone; undefined outside the provider (the runtime's own zone then). */
export function useTimeZone(): string | undefined {
  return useContext(TimeZoneContext);
}
