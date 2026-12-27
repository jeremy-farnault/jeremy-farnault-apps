import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  decide,
  entryApps,
  indexCodeChanged,
  lockfileFingerprint,
  parseEntries,
  touchedApps,
} from "./should-build.mjs";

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
    readBoth: () => ({ before, after }),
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
    assert.equal(run("scanner", ["packages/changelog/src/queries.ts"]).build, true);
  });
});

const INDEX = "packages/changelog/src/entries/index.ts";
const index = (...apps) =>
  [
    'import type { ChangelogEntry } from "../types";',
    ...apps.map((a) => `import { ${a}Entries } from "./${a}";`),
    "",
    "export const allEntries: readonly ChangelogEntry[] = [",
    ...apps.map((a) => `  ...${a}Entries,`),
    "];",
    "",
  ].join("\n");

describe("the entries' index", () => {
  it("skips a file added to its list: the new file's entries decide", () => {
    assert.equal(indexCodeChanged(index("doser"), index("doser", "voter")), false);
    assert.equal(run("scanner", [INDEX], index("doser"), index("doser", "voter")).build, false);
  });

  it("builds for any other change to it", () => {
    const sorted = index("doser").replace("];", "].sort();");
    assert.equal(run("scanner", [INDEX], index("doser"), sorted).build, true);
    assert.equal(indexCodeChanged(null, index("doser")), true);
  });
});

const lock = ({
  scannerReact = "19.2.4",
  voterDep = "",
  settings = "true",
} = {}) => `lockfileVersion: '9.0'

settings:
  autoInstallPeers: ${settings}

importers:

  .:
    devDependencies:
      turbo:
        specifier: ^2.0.0
        version: 2.5.0

  apps/scanner:
    dependencies:
      '@jf/ui':
        specifier: workspace:*
        version: link:../../packages/ui
      react:
        specifier: ^19.0.0
        version: ${scannerReact}

  apps/voter:
    dependencies:
      react:
        specifier: ^19.0.0
        version: 19.2.4${voterDep}

  packages/ui:
    dependencies:
      '@phosphor-icons/react':
        specifier: ^2.1.7
        version: 2.1.10(react@${scannerReact})

packages:

  '@phosphor-icons/react@2.1.10':
    resolution: {integrity: sha512-a}

  react@19.2.4:
    resolution: {integrity: sha512-b}

  react@19.2.5:
    resolution: {integrity: sha512-c}

  sharp@0.34.0:
    resolution: {integrity: sha512-d}

  turbo@2.5.0:
    resolution: {integrity: sha512-e}

snapshots:

  '@phosphor-icons/react@2.1.10(react@${scannerReact})':
    dependencies:
      react: ${scannerReact}

  react@19.2.4: {}

  react@19.2.5: {}

  sharp@0.34.0: {}

  turbo@2.5.0: {}
`;
const SCANNER = new Set(["apps/scanner", "packages/ui"]);
const runLock = (before, after) =>
  decide({
    appId: "scanner",
    folders: SCANNER,
    changed: ["pnpm-lock.yaml"],
    readBoth: () => ({ before, after }),
  });

describe("the lockfile", () => {
  it("skips a change to what another app installs", () => {
    const voter = lock({
      voterDep: "\n      sharp:\n        specifier: ^0.34.0\n        version: 0.34.0",
    });
    assert.equal(runLock(lock(), voter).build, false);
  });

  it("builds when the app's or its packages' dependencies move, or the settings", () => {
    assert.equal(runLock(lock(), lock({ scannerReact: "19.2.5" })).build, true);
    assert.equal(runLock(lock(), lock({ settings: "false" })).build, true);
  });

  it("builds when a package it pulls in changes, however deep", () => {
    const resigned = lock().replace("sha512-b", "sha512-x");
    assert.equal(runLock(lock(), resigned).build, true);
  });

  it("builds when the lockfile can't be read or doesn't list the app", () => {
    assert.equal(lockfileFingerprint("not a lockfile", SCANNER), null);
    assert.equal(lockfileFingerprint(lock(), new Set(["apps/tracer"])), null);
    assert.equal(runLock(null, lock()).build, true);
  });
});
