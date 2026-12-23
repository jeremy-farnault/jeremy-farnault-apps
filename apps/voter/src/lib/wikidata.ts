import type { WikidataAdapter, WikidataMatch, WikidataPerson } from "@/service/adapters";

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
export const wikidataApi: WikidataAdapter = {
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
