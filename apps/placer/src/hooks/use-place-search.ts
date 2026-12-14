import type { NominatimAddress } from "@/lib/format-address";
import { useCallback, useEffect, useRef, useState } from "react";

export type NominatimResult = {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  address?: NominatimAddress;
};

/**
 * Place search on OpenStreetMap's Nominatim. Its usage policy forbids search-as-you-type, so a
 * search runs only when asked (`search`, on Enter), and a new one cancels the one in flight.
 * `searched` is the query the results answer, or null before any search.
 */
export function usePlaceSearch() {
  const [results, setResults] = useState<NominatimResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState<string | null>(null);
  const inFlight = useRef<AbortController | null>(null);

  const clear = useCallback(() => {
    inFlight.current?.abort();
    inFlight.current = null;
    setResults([]);
    setLoading(false);
    setSearched(null);
  }, []);

  const search = useCallback(async (query: string) => {
    const q = query.trim();
    if (q.length < 2) return;
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    setLoading(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=5&addressdetails=1`,
        { signal: controller.signal }
      );
      const data: unknown = res.ok ? await res.json() : [];
      setResults(Array.isArray(data) ? (data as NominatimResult[]) : []);
      setSearched(q);
    } catch {
      if (controller.signal.aborted) return;
      setResults([]);
      setSearched(q);
    } finally {
      if (inFlight.current === controller) {
        inFlight.current = null;
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => () => inFlight.current?.abort(), []);

  return { results, loading, searched, search, clear };
}
