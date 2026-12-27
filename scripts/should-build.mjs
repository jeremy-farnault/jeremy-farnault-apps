#!/usr/bin/env node
// Vercel's "Ignored Build Step" for every app: `node ../../scripts/should-build.mjs`, run from
// the app's folder. Exit 1 builds, exit 0 skips (Vercel's convention).
//
// turbo-ignore rebuilt every app on each changelog entry, because every app depends on
// @jf/changelog. This script builds an app only when the commits since its last deployment
// change something it uses:
//   - a file in the app's folder, or in a workspace package it depends on (directly or not);
//   - a root file the build reads (package.json, the workspace and turbo config), and the
//     lockfile only where it changed what the app installs: its packages' dependencies, what
//     those pull in, and the lockfile's settings;
//   - in @jf/changelog's entries, only an entry the app shows: one naming it, or "all".
//     Indexer shows every entry. The entries' index counts only for more than its list of
//     files (a new app's file is judged by its own entries).
// Tests, Markdown and the database's migrations never count.
// When anything is unclear (no previous deployment, a commit git can't find, an entries
// file it can't read), it builds.
//
// It runs before `pnpm install`, so it uses Node and git only.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Root files every build reads. Anything else at the root (docs, the checkpoint) doesn't. */
export const ROOT_BUILD_FILES = new Set([
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "turbo.json",
]);

/** Files no build reads, wherever they are: tests, docs, and the database's migrations. */
export const NOT_BUILT = [/\.(test|spec)\.[cm]?[jt]sx?$/, /\.md$/, /^packages\/db\/drizzle\//];

export const ENTRIES_DIR = "packages/changelog/src/entries/";

/** Apps whose changelog shows every app's entries. */
export const SHOWS_ALL_ENTRIES = new Set(["indexer"]);

export const LOCKFILE = "pnpm-lock.yaml";

const ENTRIES_INDEX = `${ENTRIES_DIR}index.ts`;

/** The entries' index without its list of files: what's left is code that counts. */
function indexCode(source) {
  return source
    .split("\n")
    .filter((line) => !/^import \{ \w+Entries \} from "\.\/[\w-]+";$/.test(line))
    .filter((line) => !/^ {2}\.\.\.\w+Entries,$/.test(line))
    .join("\n");
}

/** Whether an index change is more than a file added to or removed from its list. */
export function indexCodeChanged(before, after) {
  if (before === null || after === null) return true;
  return indexCode(before) !== indexCode(after);
}

const unquote = (text) => text.trim().replace(/^'(.*)'$/, "$1");

/**
 * A pnpm v9 lockfile's top part (settings, overrides…) and its importers, packages and
 * snapshots, each entry as its block of lines. Null when it doesn't look like one.
 */
function lockSections(text) {
  const sections = { head: [], importers: new Map(), packages: new Map(), snapshots: new Map() };
  let section = "head";
  let entry = null;
  for (const line of text.split("\n")) {
    const top = /^([a-zA-Z]+):/.exec(line);
    if (top) {
      section = top[1] in sections && top[1] !== "head" ? top[1] : "head";
      entry = null;
      if (section === "head") sections.head.push(line);
      continue;
    }
    if (section === "head") {
      sections.head.push(line);
      continue;
    }
    const key = /^ {2}(\S.*?):(?: \{\})?$/.exec(line);
    if (key) {
      entry = [line];
      sections[section].set(unquote(key[1]), entry);
    } else if (entry) entry.push(line);
  }
  if (!/^lockfileVersion: '9/.test(text) || sections.importers.size === 0) return null;
  return sections;
}

/** The snapshot keys an importer's or a snapshot's block depends on. */
function dependencyKeys(block, isImporter) {
  const keys = [];
  if (isImporter) {
    let name = null;
    for (const line of block) {
      const dep = /^ {6}(\S.*):$/.exec(line);
      if (dep) name = unquote(dep[1]);
      const version = /^ {8}version: (.+)$/.exec(line);
      if (version && name && !version[1].startsWith("link:")) {
        keys.push(`${name}@${unquote(version[1])}`);
      }
    }
  } else {
    for (const line of block) {
      const dep = /^ {6}([^-\s].*?): (.+)$/.exec(line);
      if (dep && !dep[2].startsWith("link:")) keys.push(`${unquote(dep[1])}@${unquote(dep[2])}`);
    }
  }
  return keys;
}

/**
 * The part of a lockfile an app's install depends on: the top part, the importers of its
 * folders and the root's, and every package they pull in, transitively. Null when the
 * lockfile can't be read or names none of its folders.
 */
export function lockfileFingerprint(text, folders) {
  const lock = text === null ? null : lockSections(text);
  if (!lock) return null;
  const parts = [lock.head.join("\n")];
  const queue = [];
  for (const folder of [".", ...[...folders].sort()]) {
    const block = lock.importers.get(folder);
    if (!block) {
      if (folder === ".") continue;
      return null;
    }
    parts.push(block.join("\n"));
    queue.push(...dependencyKeys(block, true));
  }
  const seen = new Set();
  while (queue.length > 0) {
    const key = queue.pop();
    if (seen.has(key)) continue;
    seen.add(key);
    const snapshot = lock.snapshots.get(key);
    if (snapshot) queue.push(...dependencyKeys(snapshot, false));
  }
  for (const key of [...seen].sort()) {
    const snapshot = lock.snapshots.get(key)?.join("\n") ?? "missing";
    const pkg = lock.packages.get(key.split("(")[0])?.join("\n") ?? "missing";
    parts.push(`${key}\n${snapshot}\n${pkg}`);
  }
  return parts.join("\n");
}

/**
 * The entries of one changelog file, by id, as their source text. Null when the file doesn't
 * look like an entries file (then the caller builds). Entries are the formatter's
 * two-space-indented objects, each starting with its id.
 */
export function parseEntries(source) {
  const entries = new Map();
  const block = /^ {2}\{\n {4}id: "([^"]+)",\n[\s\S]*?^ {2}\},?$/gm;
  for (const match of source.matchAll(block)) entries.set(match[1], match[0].replace(/,$/, ""));
  const declared = (source.match(/^ {4}id: "/gm) ?? []).length;
  return declared === entries.size ? entries : null;
}

/** The apps an entry shows in: "all", or the ids in its `apps` list. */
export function entryApps(block) {
  const apps = /apps:\s*("all"|\[[^\]]*\])/.exec(block)?.[1];
  if (!apps) return "all";
  if (apps === '"all"') return "all";
  return [...apps.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
}

/**
 * The apps whose changelog an entries file's change touches: those named by an entry that was
 * added, removed or edited. Null when either version can't be read.
 */
export function touchedApps(before, after) {
  const old = parseEntries(before ?? "");
  const now = parseEntries(after ?? "");
  if (!old || !now) return null;
  const apps = new Set();
  for (const id of new Set([...old.keys(), ...now.keys()])) {
    const a = old.get(id);
    const b = now.get(id);
    if (a === b) continue;
    for (const block of [a, b]) {
      if (!block) continue;
      const named = entryApps(block);
      if (named === "all") return "all";
      for (const app of named) apps.add(app);
    }
  }
  return apps;
}

/** Workspace folders by package name: every apps/* and packages/* with a package.json. */
export function workspaceFolders(root) {
  const folders = new Map();
  for (const group of ["apps", "packages"]) {
    const dir = join(root, group);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir)) {
      const manifest = join(dir, name, "package.json");
      if (!existsSync(manifest)) continue;
      folders.set(JSON.parse(readFileSync(manifest, "utf8")).name, `${group}/${name}`);
    }
  }
  return folders;
}

/** The folders an app's build reads: its own and its workspace dependencies', transitively. */
export function buildFolders(root, appFolder) {
  const byName = workspaceFolders(root);
  const folders = new Set();
  const visit = (folder) => {
    if (folders.has(folder)) return;
    folders.add(folder);
    const manifest = JSON.parse(readFileSync(join(root, folder, "package.json"), "utf8"));
    for (const deps of [manifest.dependencies, manifest.devDependencies]) {
      for (const [name, version] of Object.entries(deps ?? {})) {
        const dep = byName.get(name);
        if (dep && String(version).startsWith("workspace:")) visit(dep);
      }
    }
  };
  visit(appFolder);
  return folders;
}

/**
 * Whether an app needs a build, and why. `changed` are the changed paths; `readBoth(path)`
 * gives a file's text before and after (null where it doesn't exist), for the lockfile, the
 * entries' index and the entries.
 */
export function decide({ appId, folders, changed, readBoth }) {
  for (const path of changed) {
    if (NOT_BUILT.some((pattern) => pattern.test(path))) continue;
    if (path === LOCKFILE) {
      const { before, after } = readBoth(path);
      const old = lockfileFingerprint(before, folders);
      const now = lockfileFingerprint(after, folders);
      if (old === null || now === null || old !== now) {
        return { build: true, reason: `${path} (what it installs)` };
      }
      continue;
    }
    if (ROOT_BUILD_FILES.has(path)) return { build: true, reason: path };
    const folder = [...folders].find((f) => path.startsWith(`${f}/`));
    if (!folder) continue;
    if (path === ENTRIES_INDEX) {
      const { before, after } = readBoth(path);
      if (indexCodeChanged(before, after)) return { build: true, reason: path };
      continue;
    }
    if (!path.startsWith(ENTRIES_DIR)) return { build: true, reason: path };
    const { before, after } = readBoth(path);
    const apps = touchedApps(before, after);
    if (apps === null) return { build: true, reason: `${path} (unreadable)` };
    if (apps === "all" || apps.has(appId) || (apps.size > 0 && SHOWS_ALL_ENTRIES.has(appId))) {
      return { build: true, reason: `${path} (an entry it shows)` };
    }
  }
  return { build: false, reason: "nothing it uses changed" };
}

function git(root, ...args) {
  return execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
}

function hasCommit(root, sha) {
  try {
    git(root, "cat-file", "-e", `${sha}^{commit}`);
    return true;
  } catch {
    return false;
  }
}

function fileAt(root, sha, path) {
  try {
    return git(root, "show", `${sha}:${path}`);
  } catch {
    return null; // Added or deleted in the range.
  }
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const appFolder = relative(root, process.cwd());
  const appId = appFolder.split("/")[1] ?? appFolder;
  const base = process.argv[2] ?? process.env.VERCEL_GIT_PREVIOUS_SHA;
  const head = process.argv[3] ?? process.env.VERCEL_GIT_COMMIT_SHA ?? "HEAD";
  const say = (build, reason) => {
    console.log(`${build ? "Build" : "Skip"} ${appFolder}: ${reason}`);
    process.exit(build ? 1 : 0);
  };

  if (!appFolder.startsWith("apps/")) say(true, "not run from an app's folder");
  if (!base) say(true, "no previous deployment");
  if (!hasCommit(root, base)) {
    // Vercel clones shallow: fetch the last deployed commit on its own.
    try {
      git(root, "fetch", "--quiet", "--depth=1", "origin", base);
    } catch {
      say(true, `can't fetch ${base}`);
    }
  }

  let changed;
  try {
    changed = git(root, "diff", "--name-only", "--no-renames", base, head)
      .split("\n")
      .filter(Boolean);
  } catch {
    say(true, `can't diff ${base}..${head}`);
  }
  const { build, reason } = decide({
    appId,
    folders: buildFolders(root, appFolder),
    changed,
    readBoth: (path) => ({ before: fileAt(root, base, path), after: fileAt(root, head, path) }),
  });
  say(build, reason);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
