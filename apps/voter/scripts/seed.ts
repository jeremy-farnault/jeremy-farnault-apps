// Seeds approved people and their photos from a JSON file (see seed/people.example.json):
//   pnpm --filter @jf/voter seed seed/people.json
// Safe to re-run: people are matched by Wikidata id and only new photos are added.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { voterService } from "../src/service";
import type { SeedPerson } from "../src/service/voter-service";

const file = process.argv[2];
if (!file) {
  console.error("Usage: pnpm --filter @jf/voter seed <people.json>");
  process.exit(1);
}

async function main(path: string) {
  const people = JSON.parse(readFileSync(resolve(path), "utf8")) as SeedPerson[];
  await voterService().seedPeople(people);
  console.log(`Seeded ${people.length} people.`);
}

main(file).then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  }
);
