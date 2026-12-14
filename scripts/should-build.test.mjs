import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decide, entryApps, parseEntries, touchedApps } from "./should-build.mjs";

const entry = (id, apps, title = "A change") => `  {
    id: "${id}",
    date: "2026-12-13",
    kind: "new",
    title: "${title}",
    description: "Something.",
    apps: ${apps},
  },`;
const file = (...entries) =>
  `import type { ChangelogEntry } from "../types";\n\nexport const e: ChangelogEntry[] = [\n${entries.join("\n")}\n];\n`;

const FOLDERS = new Set(["apps/scanner", "packages/ui", "packages/changelog"]);
const ENTRIES = "packages/changelog/src/entries/scanner.ts";
const run = (appId, changed, before = "", after = "") =>
  decide({
    appId,
    folders: FOLDERS,
    changed,
    readEntries: () => ({ before, after }),
  });

describe("entries", () => {
  it("reads each entry and the apps it names", () => {
    const entries = parseEntries(file(entry("a", '["scanner"]'), entry("b", '"all"')));
    assert.deepEqual([...entries.keys()], ["a", "b"]);
    assert.deepEqual(entryApps(entries.get("a")), ["scanner"]);
    assert.equal(entryApps(entries.get("b")), "all");
  });

  it("reads a list the formatter split over lines", () => {
    assert.deepEqual(entryApps(entry("a", '[\n      "classer",\n      "doser",\n    ]')), [
      "classer",
      "doser",
    ]);
  });

  it("refuses a file whose entries it can't all find", () => {
    assert.equal(parseEntries('  { id: "a", apps: "all" },\n    id: "b",'), null);
  });

  it("names the apps of added, edited and removed entries only", () => {
    const before = file(
      entry("a", '["scanner"]'),
      entry("b", '["doser"]'),
      entry("c", '["noter"]')
    );
    const after = file(
      entry("a", '["scanner"]'),
      entry("b", '["doser"]', "Edited"),
      entry("d", '["tracer"]')
    );
    assert.deepEqual([...touchedApps(before, after)].sort(), ["doser", "noter", "tracer"]);
  });
});

describe("decide", () => {
  it("builds for the app's own files and its packages", () => {
    assert.equal(run("scanner", ["apps/scanner/src/page.tsx"]).build, true);
    assert.equal(run("scanner", ["packages/ui/src/button.tsx"]).build, true);
    assert.equal(run("scanner", ["pnpm-lock.yaml"]).build, true);
  });

  it("skips other apps, unused packages, root docs, tests and migrations", () => {
    const changed = [
      "apps/doser/src/page.tsx",
      "packages/db/src/schema.ts",
      "changelog-checkpoint.json",
      "README.md",
      "apps/scanner/src/lib/reader.test.ts",
      "packages/db/drizzle/0050_x.sql",
    ];
    assert.equal(run("scanner", changed).build, false);
  });

  it("builds for a changelog entry the app shows, not for another app's", () => {
    const before = file(entry("a", '["scanner"]'));
    const doser = file(entry("a", '["scanner"]'), entry("b", '["doser"]'));
    const scanner = file(entry("a", '["scanner"]'), entry("b", '["doser", "scanner"]'));
    const all = file(entry("a", '["scanner"]'), entry("b", '"all"'));
    assert.equal(run("scanner", [ENTRIES], before, doser).build, false);
    assert.equal(run("scanner", [ENTRIES], before, scanner).build, true);
    assert.equal(run("scanner", [ENTRIES], before, all).build, true);
  });

  it("builds Indexer for any entry, since it shows them all", () => {
    const before = file(entry("a", '["scanner"]'));
    const after = file(entry("a", '["scanner"]'), entry("b", '["doser"]'));
    assert.equal(run("indexer", [ENTRIES], before, after).build, true);
  });

  it("builds when an entries file can't be read, or for the changelog's code", () => {
    assert.equal(run("scanner", [ENTRIES], "", '  {\n    id: "x"').build, true);
    assert.equal(run("scanner", ["packages/changelog/src/entries/index.ts"]).build, true);
    assert.equal(run("scanner", ["packages/changelog/src/queries.ts"]).build, true);
  });
});
