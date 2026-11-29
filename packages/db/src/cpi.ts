// Price-index rules, kept pure (no database, no network) so they can be tested on their own.
//
// Each supported currency reads one series:
// - SEK and EUR: Eurostat's HICP (`prc_hicp_minr`, all items, 2025 = 100), monthly and current.
//   OECD and Statistics Sweden stopped Sweden's series at 2025 when the indices were rebased.
// - USD and GBP: OECD's CPI, monthly. NZD and CAD: OECD's CPI, quarterly only.
// - JPY: no free monthly or quarterly series found, so none.

export interface CpiRow {
  currency: string;
  month: string;
  value: number;
}

/** Eurostat area per currency. */
export const EUROSTAT_AREAS: Record<string, string> = { SEK: "SE", EUR: "EA20" };

/** OECD area per currency. */
export const OECD_AREAS: Record<string, string> = {
  USD: "USA",
  GBP: "GBR",
  NZD: "NZL",
  CAD: "CAN",
};

export function eurostatUrl(sinceMonth: string): string {
  const geos = Object.values(EUROSTAT_AREAS)
    .map((geo) => `geo=${geo}`)
    .join("&");
  return `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?${geos}&coicop18=TOTAL&unit=I25&sinceTimePeriod=${sinceMonth}`;
}

/** OECD answers Node's default `Accept-Language: *` with a 500, so ask in plain terms. */
export const OECD_HEADERS = { Accept: "text/csv", "Accept-Language": "en" };

export function oecdUrl(sinceMonth: string): string {
  const areas = Object.values(OECD_AREAS).join("+");
  return `https://sdmx.oecd.org/public/rest/data/OECD.SDD.TPS,DSD_PRICES@DF_PRICES_ALL,1.0/${areas}.M+Q.N.CPI.IX._T.N._Z?startPeriod=${sinceMonth}&dimensionAtObservation=AllDimensions&format=csv`;
}

/** The fields of Eurostat's JSON-stat answer that the parser reads. */
export interface EurostatJson {
  value: Record<string, number>;
  size: number[];
  id: string[];
  dimension: Record<string, { category: { index: Record<string, number> } }>;
}

/** Rows from Eurostat's JSON-stat answer, by the currency of each area. */
export function parseEurostat(json: EurostatJson): CpiRow[] {
  const geoIndex = json.dimension.geo?.category.index ?? {};
  const timeIndex = json.dimension.time?.category.index ?? {};
  const times = Object.keys(timeIndex).length;
  // geo and time are the only dimensions with more than one value, and time is last.
  const currencyOf = Object.fromEntries(
    Object.entries(EUROSTAT_AREAS).map(([currency, geo]) => [geo, currency])
  );
  const rows: CpiRow[] = [];
  for (const [geo, g] of Object.entries(geoIndex)) {
    const currency = currencyOf[geo];
    if (!currency) continue;
    for (const [month, t] of Object.entries(timeIndex)) {
      const value = json.value[String(g * times + t)];
      if (value !== undefined) rows.push({ currency, month, value });
    }
  }
  return rows;
}

/** `2026-Q3` → `["2026-07", "2026-08", "2026-09"]`. */
export function quarterMonths(quarter: string): string[] {
  const [year, q] = quarter.split("-Q") as [string, string];
  const first = (Number(q) - 1) * 3 + 1;
  return [0, 1, 2].map((i) => `${year}-${String(first + i).padStart(2, "0")}`);
}

/**
 * Rows from OECD's CSV answer, by the currency of each area. An area with a monthly series
 * uses it; one with only a quarterly series has each quarter's value on its three months.
 */
export function parseOecdCsv(csv: string): CpiRow[] {
  const [header, ...lines] = csv.trim().split(/\r?\n/);
  const columns = (header ?? "").split(",");
  const col = (name: string) => columns.indexOf(name);
  const [area, freq, period, value] = [
    col("REF_AREA"),
    col("FREQ"),
    col("TIME_PERIOD"),
    col("OBS_VALUE"),
  ];
  const currencyOf = Object.fromEntries(
    Object.entries(OECD_AREAS).map(([currency, code]) => [code, currency])
  );

  const monthly = new Map<string, CpiRow[]>();
  const quarterly = new Map<string, CpiRow[]>();
  for (const line of lines) {
    const cells = line.split(",");
    const currency = currencyOf[cells[area] ?? ""];
    const observed = Number(cells[value]);
    if (!currency || cells[value] === "" || !Number.isFinite(observed)) continue;
    if (cells[freq] === "M") {
      monthly.set(currency, [
        ...(monthly.get(currency) ?? []),
        { currency, month: cells[period] as string, value: observed },
      ]);
    } else if (cells[freq] === "Q") {
      const months = quarterMonths(cells[period] as string);
      quarterly.set(currency, [
        ...(quarterly.get(currency) ?? []),
        ...months.map((month) => ({ currency, month, value: observed })),
      ]);
    }
  }
  return Object.keys(OECD_AREAS).flatMap(
    (currency) => monthly.get(currency) ?? quarterly.get(currency) ?? []
  );
}
