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
  image: "P18",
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
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
    const wait = BACKOFF_MS[attempt];
    // Wikimedia throttles bursts: wait and ask again.
    if (response.status === 429 && wait !== undefined) {
      await new Promise((resolve) => setTimeout(resolve, wait));
      continue;
    }
    if (!response.ok) throw new Error(`Wikidata answered ${response.status}`);
    return (await response.json()) as T;
  }
}

const BACKOFF_MS = [2000, 5000];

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
export function famousPeopleQuery({ gender, occupations, country, limit }: FamousQuery): string {
  if (
    occupations.length === 0 ||
    !occupations.every((o) => QID.test(o)) ||
    (country !== undefined && !QID.test(country))
  ) {
    throw new Error("Occupations and country must be Wikidata ids");
  }
  const rows = Math.max(1, Math.min(200, Math.floor(limit)));
  // Starting from the sitelink count (a range the engine can scan) keeps the query fast.
  return `SELECT DISTINCT ?p ?pLabel ?pDescription ?links ?birth WHERE {
  ?p wikibase:sitelinks ?links. hint:Prior hint:rangeSafe true. FILTER(?links >= ${MIN_SITELINKS})
  VALUES ?occ { ${occupations.map((o) => `wd:${o}`).join(" ")} }
  ?p wdt:P106 ?occ; wdt:P21 wd:${GENDER[gender]};${country ? ` wdt:P27 wd:${country};` : ""} wdt:P31 wd:Q5; wdt:P569 ?birth.
  FILTER(?birth >= "1950-01-01"^^xsd:dateTime)
  FILTER NOT EXISTS { ?p wdt:P570 [] }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }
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
    return (await wikidataApi.getPeople([wikidataId]))[0] ?? null;
  },

  async getPeople(wikidataIds) {
    const ids = [...new Set(wikidataIds.filter((id) => QID.test(id)))];
    // wbgetentities takes at most 50 ids per call.
    const fetchEntities = async (list: string[], props: string) => {
      const found: Record<string, Entity> = {};
      for (let i = 0; i < list.length; i += 50) {
        const batch = await call<{ entities: Record<string, Entity> }>({
          action: "wbgetentities",
          ids: list.slice(i, i + 50).join("|"),
          props,
          languages: "en|mul",
        });
        Object.assign(found, batch.entities);
      }
      return found;
    };
    const entities = await fetchEntities(ids, "labels|claims");
    const people = ids.flatMap((id) => {
      const entity = entities[id];
      return entity && entity.missing === undefined ? [{ id, entity }] : [];
    });
    // The genders, countries and occupations they refer to, named in one go.
    const referenced = [
      ...new Set(
        people.flatMap(({ entity }) => [
          ...entityIds(entity, PROPERTY.gender),
          ...entityIds(entity, PROPERTY.citizenship),
          ...entityIds(entity, PROPERTY.occupation),
        ])
      ),
    ];
    const labels = await fetchEntities(referenced, "labels");
    const names = (list: string[]) => list.flatMap((id) => label(labels[id]) ?? []);
    return people.map(({ id, entity }): WikidataPerson => {
      const image = entity.claims?.[PROPERTY.image]?.[0]?.mainsnak?.datavalue?.value;
      return {
        wikidataId: id,
        name: label(entity) ?? id,
        isHuman: entityIds(entity, PROPERTY.instanceOf).includes(HUMAN),
        gender: names(entityIds(entity, PROPERTY.gender))[0]?.toLowerCase() ?? null,
        countries: names(entityIds(entity, PROPERTY.citizenship)),
        occupations: names(entityIds(entity, PROPERTY.occupation)),
        birthDate: isoDate(entity, PROPERTY.birth),
        deathDate: isoDate(entity, PROPERTY.death),
        image: typeof image === "string" ? image : null,
      };
    });
  },
};
