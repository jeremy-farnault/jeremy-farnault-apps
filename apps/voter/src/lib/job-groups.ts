/**
 * Job groups: Wikidata's many occupations ("film actor", "singer-songwriter"…) sorted into the
 * few that tops are filtered by. Worked out from the occupation labels Voter already stores,
 * so they cover everyone with no migration; someone can be in several groups, or none.
 */
export const JOB_GROUPS = [
  {
    slug: "actor",
    label: "Actors",
    labels: /\b(actor|actress)\b/,
    // The Wikidata occupations a bulk add asks for, checked on Wikidata.
    occupationIds: ["Q33999", "Q10800557", "Q10798782", "Q2259451", "Q2405480"],
  },
  {
    slug: "singer",
    label: "Singers",
    labels: /\b(singer|rapper|musician|songwriter|recording artist|vocalist|idol)\b/,
    occupationIds: ["Q177220", "Q488205", "Q2252262", "Q639669", "Q753110"],
  },
  {
    slug: "model",
    label: "Models",
    labels: /(?<!role )\bmodel\b|\bbeauty pageant contestant\b|\bbeauty queen\b/,
    occupationIds: ["Q4610556", "Q3357567", "Q18581305"],
  },
  {
    slug: "athlete",
    label: "Athletes",
    labels:
      /(\bplayer$|\bathlete\b|athletics competitor|\bfootballer\b|\bswimmer\b|\bboxer\b|\bsprinter\b|\bgymnast\b|\bcyclist\b|\bskier\b|racing driver|\bwrestler\b|martial artist|\bfighter\b|\bskater\b|\brunner\b|\bgolfer\b|\bsurfer\b)/,
    occupationIds: ["Q937857", "Q10833314", "Q3665646", "Q11513337", "Q10843402"],
  },
  {
    slug: "tv-online",
    label: "TV and online",
    labels:
      /(television presenter|tv presenter|television host|talk show host|television personality|\bpresenter\b|\byoutuber\b|\binfluencer\b|social media personality|internet celebrity|\bstreamer\b|\bvlogger\b)/,
    occupationIds: ["Q947873", "Q13590141", "Q17125263", "Q2906862"],
  },
] as const;

export type JobGroup = (typeof JOB_GROUPS)[number]["slug"];

export function isJobGroup(slug: string): slug is JobGroup {
  return JOB_GROUPS.some((g) => g.slug === slug);
}

export function jobGroupLabel(slug: JobGroup): string {
  return JOB_GROUPS.find((g) => g.slug === slug)?.label ?? slug;
}

/** The job groups a person's occupations put them in, in JOB_GROUPS' order. */
export function jobGroupsOf(occupations: string[]): JobGroup[] {
  const lower = occupations.map((o) => o.toLowerCase().trim());
  // "video game player" and "poker player" aren't athletes.
  const sporting = lower.filter((o) => !/\b(video game|poker|chess|esports?)\b/.test(o));
  return JOB_GROUPS.filter((g) =>
    (g.slug === "athlete" ? sporting : lower).some((o) => g.labels.test(o))
  ).map((g) => g.slug);
}

/** The Wikidata occupation ids a job group's famous-people query asks for. */
export function jobGroupOccupations(slug: JobGroup): readonly string[] {
  return JOB_GROUPS.find((g) => g.slug === slug)?.occupationIds ?? [];
}
