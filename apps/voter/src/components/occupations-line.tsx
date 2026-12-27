"use client";

import { splitOccupations } from "@/lib/occupations";
import { useState } from "react";

/** Occupations and countries in one line: three occupations, then '+N more' to expand. */
export function OccupationsLine({
  occupations,
  countries,
  living,
}: {
  occupations: string[];
  countries: string[];
  living: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const { shown, hidden } = splitOccupations(occupations);
  const capitalised = (o: string) => o.charAt(0).toUpperCase() + o.slice(1);
  const visible = expanded ? [...shown, ...hidden] : shown;

  return (
    <p className="text-sm text-(--text-muted)">
      {visible.map(capitalised).join(" · ")}
      {!expanded && hidden.length > 0 && (
        <>
          {" "}
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="font-medium text-(--primary) hover:underline"
          >
            +{hidden.length} more
          </button>
        </>
      )}
      {(countries.length > 0 || !living) && (
        <span className="block text-(--text-subtle)">
          {[...countries, ...(living ? [] : ["Deceased"])].join(" · ")}
        </span>
      )}
    </p>
  );
}
