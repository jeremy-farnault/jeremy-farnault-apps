import type {
  FamousPerson,
  FamousQuery,
  WikidataAdapter,
  WikidataMatch,
  WikidataPerson,
} from "@/service/adapters";

const API = "https://www.wikidata.org/w/api.php";
// Wikimedia asks API clients to identify themselves.
const USER_AGENT = "Voter/0.1 (https://voter.jeremyfarnault.com)";

const HUMAN = "Q5";
const PROPERTY = {
  instanceOf: "P31",
  gender: "P21",
  citizenship: "P27",
  occupation: "P106",
  birth: "P569",
  death: "P570",
} as const;

interface Claim {
  mainsnak?: { datavalue?: { value?: unknown } };
}
interface Entity {
  id: string;
  missing?: string;
  labels?: Record<string, { value: string }>;
  claims?: Record<string, Claim[]>;
}

async function call<T>(params: Record<string, string>): Promise<T> {
  const url = new URL(API);
  for (const [k, v] of Object.entries({ ...params, format: "json", origin: "*" })) {
    url.searchParams.set(k, v);
  }
  const response = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!response.ok) throw new Error(`Wikidata answered ${response.status}`);
  return (await response.json()) as T;
}

function entityIds(entity: Entity, property: string): string[] {
  return (entity.claims?.[property] ?? []).flatMap((claim) => {
    const value = claim.mainsnak?.datavalue?.value as { id?: string } | undefined;
    return value?.id ? [value.id] : [];
  });
}

/** A Wikidata time ("+1990-07-02T00:00:00Z") as an ISO date, when it's precise to the day. */
function isoDate(entity: Entity, property: string): string | null {
  const value = entity.claims?.[property]?.[0]?.mainsnak?.datavalue?.value as
    | { time?: string; precision?: number }
    | undefined;
  if (!value?.time || (value.precision ?? 0) < 11) return null;
  const match = /^\+(\d{4})-(\d{2})-(\d{2})/.exec(value.time);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

/** The English label, or the language-neutral one (`mul`) Wikidata now uses for many names. */
function label(entity: Entity | undefined): string | null {
  return entity?.labels?.en?.value ?? entity?.labels?.mul?.value ?? null;
}

/** The live Wikidata API: search by name, then one person's claims with their labels. */
const SPARQL = "https://query.wikidata.org/sparql";
const GENDER = { female: "Q6581072", male: "Q6581097" } as const;
const QID = /^Q\d+$/;
/** Fewer Wikipedia languages than this, and someone is rarely known outside their country. */
const MIN_SITELINKS = 40;

/** The SPARQL for a list of famous people. Ids are checked, never pasted in unchecked. */
export function famousPeopleQuery({ gender, occupation, country, limit }: FamousQuery): string {
  if (!QID.test(occupation) || (country !== undefined && !QID.test(country))) {
    throw new Error("Occupation and country must be Wikidata ids");
  }
  const rows = Math.max(1, Math.min(200, Math.floor(limit)));
  // Starting from the sitelink count (a range the engine can scan) keeps the query fast.
  return `SELECT ?p ?pLabel ?pDescription ?links ?birth WHERE {
  ?p wikibase:sitelinks ?links. hint:Prior hint:rangeSafe true. FILTER(?links >= ${MIN_SITELINKS})
  ?p wdt:P106 wd:${occupation}; wdt:P21 wd:${GENDER[gender]};${country ? ` wdt:P27 wd:${country};` : ""} wdt:P31 wd:Q5; wdt:P569 ?birth.
  FILTER(?birth >= "1950-01-01"^^xsd:dateTime)
  FILTER NOT EXISTS { ?p wdt:P570 [] }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
} ORDER BY DESC(?links) LIMIT ${rows}`;
}

interface Binding {
  [name: string]: { value: string } | undefined;
}

export const wikidataApi: WikidataAdapter = {
  async famousPeople(query) {
    const url = new URL(SPARQL);
    url.searchParams.set("query", famousPeopleQuery(query));
    const response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/sparql-results+json" },
    });
    if (!response.ok) throw new Error(`Wikidata answered ${response.status}`);
    const body = (await response.json()) as { results: { bindings: Binding[] } };
    const seen = new Set<string>();
    const people: FamousPerson[] = [];
    for (const b of body.results.bindings) {
      const wikidataId = b.p?.value.split("/").pop() ?? "";
      const name = b.pLabel?.value ?? "";
      // An entry with no English name comes back labelled with its id.
      if (!QID.test(wikidataId) || seen.has(wikidataId) || !name || name === wikidataId) continue;
      seen.add(wikidataId);
      people.push({
        wikidataId,
        name,
        description: b.pDescription?.value ?? null,
        sitelinks: Number(b.links?.value ?? 0),
        birthDate: b.birth?.value.slice(0, 10) ?? null,
      });
    }
    return people;
  },

  async search(query) {
    const result = await call<{
      search?: { id: string; label?: string; description?: string }[];
    }>({ action: "wbsearchentities", search: query, language: "en", type: "item", limit: "10" });
    return (result.search ?? []).map(
      (r): WikidataMatch => ({
        wikidataId: r.id,
        name: r.label ?? r.id,
        description: r.description ?? null,
      })
    );
  },

  async getPerson(wikidataId) {
    if (!/^Q\d+$/.test(wikidataId)) return null;
    const { entities } = await call<{ entities: Record<string, Entity> }>({
      action: "wbgetentities",
      ids: wikidataId,
      props: "labels|claims",
      languages: "en|mul",
    });
    const entity = entities[wikidataId];
    if (!entity || entity.missing !== undefined) return null;

    const gender = entityIds(entity, PROPERTY.gender);
    const countries = entityIds(entity, PROPERTY.citizenship);
    const occupations = entityIds(entity, PROPERTY.occupation);
    const referenced = [...new Set([...gender, ...countries, ...occupations])];
    // wbgetentities takes at most 50 ids per call.
    const labels: Record<string, Entity> = {};
    for (let i = 0; i < referenced.length; i += 50) {
      const batch = await call<{ entities: Record<string, Entity> }>({
        action: "wbgetentities",
        ids: referenced.slice(i, i + 50).join("|"),
        props: "labels",
        languages: "en|mul",
      });
      Object.assign(labels, batch.entities);
    }
    const names = (ids: string[]) => ids.flatMap((id) => label(labels[id]) ?? []);

    const person: WikidataPerson = {
      wikidataId,
      name: label(entity) ?? wikidataId,
      isHuman: entityIds(entity, PROPERTY.instanceOf).includes(HUMAN),
      gender: names(gender)[0]?.toLowerCase() ?? null,
      countries: names(countries),
      occupations: names(occupations),
      birthDate: isoDate(entity, PROPERTY.birth),
      deathDate: isoDate(entity, PROPERTY.death),
    };
    return person;
  },
};
