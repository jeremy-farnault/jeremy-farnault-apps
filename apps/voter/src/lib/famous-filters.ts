/** Countries the admin can pick from, as Wikidata ids; none means anywhere. */
export const COUNTRIES = [
  { id: "Q30", label: "United States" },
  { id: "Q145", label: "United Kingdom" },
  { id: "Q16", label: "Canada" },
  { id: "Q408", label: "Australia" },
  { id: "Q142", label: "France" },
  { id: "Q183", label: "Germany" },
  { id: "Q29", label: "Spain" },
  { id: "Q38", label: "Italy" },
  { id: "Q34", label: "Sweden" },
  { id: "Q155", label: "Brazil" },
  { id: "Q96", label: "Mexico" },
  { id: "Q668", label: "India" },
  { id: "Q17", label: "Japan" },
  { id: "Q884", label: "South Korea" },
] as const;

export const isCountry = (id: string) => COUNTRIES.some((c) => c.id === id);
