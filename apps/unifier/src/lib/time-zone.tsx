"use client";

import { type ReactNode, createContext, useContext } from "react";

// The user's time zone (from the cookie their browser writes), set once by the protected
// layout. Server and browser render days and times in it, so they never disagree.
const TimeZoneContext = createContext<string | undefined>(undefined);

/**
 * A component, not `TimeZoneContext.Provider` itself: the protected layout is a server
 * component, and a server component can only render a client export that is a function
 * (in React 19 a context's Provider is the context object, which throws error #306).
 */
export function TimeZoneProvider({
  value,
  children,
}: { value: string | undefined; children: ReactNode }) {
  return <TimeZoneContext value={value}>{children}</TimeZoneContext>;
}

/** The user's time zone; undefined outside the provider (the runtime's own zone then). */
export function useTimeZone(): string | undefined {
  return useContext(TimeZoneContext);
}
