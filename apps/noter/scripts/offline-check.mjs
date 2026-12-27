// Noter's offline check: a local production build in headless Chromium, the network cut.
//
//   pnpm --filter @jf/noter offline:check [--no-build]
//
// Builds Noter (unless --no-build), serves it with `next start` on a free port, and checks the
// service worker: it activates, the page reloads offline, a new worker waits for the toast's
// Reload in a page in use, and one found as the app opens is taken without asking. Then the app itself, with the API stubbed: the notes
// render from the device's store and the shell moves between folders without page loads. Screenshots go to apps/noter/screenshots/ (ignored).
// Exits non-zero on a page error or a failed check. Needs no database and no sign-in: it uses
// /changelog, which renders without a session. Allowed by the repo's CLAUDE.md for Noter's
// Local First phase 2 only; never the dev server.

import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { pageRevision } from "../../../packages/app-shell/src/pin-page-revisions.mjs";

const APP = join(dirname(fileURLToPath(import.meta.url)), "..");
const SHOTS = join(APP, "screenshots");
const SW_FILE = join(APP, "public", "sw.js");
// Placeholders: the pages checked here never reach the database.
const ENV = {
  ...process.env,
  DATABASE_URL: process.env.DATABASE_URL ?? "postgres://offline:check@127.0.0.1:1/none",
  BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET ?? "offline-check-secret-offline-check",
  NEXT_TELEMETRY_DISABLED: "1",
};

const ZERO_ID = "00000000-0000-4000-8000-000000000000";
const FIXTURE_NOTE = "Shopping list";

/** What the stubbed pull answers: a folder with a note inside, a pinned note, an archived one. */
function pullFixture() {
  const at = "2026-12-20T10:00:00.000Z";
  const row = { userId: "me", createdAt: at, updatedAt: at, archivedAt: null };
  const note = { ...row, parentFolderId: null, body: null, backgroundColor: null, pinned: false };
  const ids = {
    folder: "11111111-1111-4111-8111-111111111111",
    shopping: "22222222-2222-4222-8222-222222222222",
    inside: "33333333-3333-4333-8333-333333333333",
    old: "44444444-4444-4444-8444-444444444444",
    reminder: "55555555-5555-4555-8555-555555555555",
  };
  const reminder = {
    id: ids.reminder,
    userId: "me",
    noteId: ids.shopping,
    blockId: "block-1",
    title: "Buy milk",
    scheduledAt: "2099-01-01T09:00:00.000Z",
    repeatRule: "NONE",
    firedAt: null,
    isDone: false,
    createdAt: at,
    updatedAt: at,
  };
  return {
    ids,
    body: {
      now: "2026-12-25T10:00:00.000Z",
      userId: "me",
      folders: [{ ...row, id: ids.folder, parentFolderId: null, name: "Work", color: null }],
      notes: [
        { ...note, id: ids.shopping, title: FIXTURE_NOTE, pinned: true },
        { ...note, id: ids.inside, title: "Inside the folder", parentFolderId: ids.folder },
        { ...note, id: ids.old, title: "An archived note", archivedAt: at },
      ],
      reminders: [reminder],
      manifest: {
        hash: "fixture",
        ids: {
          folders: [ids.folder],
          notes: [ids.shopping, ids.inside, ids.old],
          reminders: [ids.reminder],
        },
      },
    },
  };
}

const failures = [];
function check(ok, label) {
  console.log(`${ok ? "✓" : "✗"} ${label}`);
  if (!ok) failures.push(label);
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function waitFor(url, ms = 60_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`${url} never answered`);
}

/** The precached shell's revision in a built worker (ticket 12), or null. */
function shellRevision() {
  if (!existsSync(SW_FILE)) return null;
  const match = readFileSync(SW_FILE, "utf8").match(/\{'revision':'([^']+)','url':'\/'\}/);
  return match?.[1] ?? null;
}

if (!process.argv.includes("--no-build")) {
  console.log("Building Noter…");
  const build = spawnSync("pnpm", ["build"], { cwd: APP, env: ENV, stdio: "inherit" });
  if (build.status !== 0) process.exit(build.status ?? 1);
}

mkdirSync(SHOTS, { recursive: true });
const port = await freePort();
const base = `http://127.0.0.1:${port}`;
const server = spawn("pnpm", ["exec", "next", "start", "-p", String(port), "-H", "127.0.0.1"], {
  cwd: APP,
  // Better Auth needs its own URL once cross-subdomain cookies are on.
  env: { ...ENV, BETTER_AUTH_URL: base },
  stdio: ["ignore", "ignore", "inherit"],
  detached: true,
});
const swOriginal = readFileSync(SW_FILE, "utf8");

let browser;
try {
  await waitFor(`${base}/changelog`);
  // CHROMIUM_PATH if set, else the browser pre-installed in cloud sessions, else Playwright's own.
  const executablePath =
    process.env.CHROMIUM_PATH ??
    (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);
  browser = await chromium.launch(executablePath ? { executablePath } : {});

  // 0. Signed out (no middleware since Local First ticket 08): the API answers for itself with
  // a 401 and a JSON body, and the pages send you to sign in without any of your data.
  for (const path of ["/api/sync/pull", "/api/search?q=x"]) {
    const res = await fetch(`${base}${path}`, { redirect: "manual" });
    const body = await res.text();
    check(res.status === 401 && body.includes("Unauthorized"), `${path} signed out is a 401 JSON`);
  }
  const push = await fetch(`${base}/api/sync/push`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ v: 1, ops: [] }),
  });
  check(
    push.status === 401 && (await push.text()).includes("Unauthorized"),
    "/api/sync/push signed out is a 401 JSON"
  );
  const cron = await fetch(`${base}/api/cron/reminders`, { redirect: "manual" });
  check(cron.status === 401, "/api/cron/reminders without its token is a 401, not a redirect");
  // The pages are one static shell since ticket 10: no redirect, and nothing of anyone's in
  // them (the data comes from the device's store). Signing in is the auth gate's (ticket 11).
  for (const path of ["/", "/archive", `/note/${ZERO_ID}`]) {
    const res = await fetch(`${base}${path}`, { redirect: "manual" });
    const body = await res.text();
    check(
      res.status === 200 && !body.includes(FIXTURE_NOTE) && !body.includes("NEXT_REDIRECT"),
      `${path} serves the static shell, with no data`
    );
  }
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));
  const shot = (name) => page.screenshot({ path: join(SHOTS, `${name}.png`) });

  // 1. The worker installs, activates and controls the page.
  await page.goto(`${base}/changelog`);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, {
    timeout: 15_000,
  });
  check(true, "service worker activated and controls the page");
  await shot("01-online");

  // 2. The shell `/` is precached, under a hash of the page without its build ID: a build that
  // doesn't change the page doesn't change the worker, so it shows no update toast.
  const revision = shellRevision();
  const next = join(APP, ".next");
  const html = readFileSync(join(next, "server", "app", "index.html"), "utf8");
  const buildId = readFileSync(join(next, "BUILD_ID"), "utf8").trim();
  check(revision === pageRevision(html, buildId), "the worker precaches / under the page's hash");
  check(!swOriginal.includes("_buildManifest"), "no build-ID files precached");

  // 3. In a page in use, a new build's worker waits and offers to reload; Reload hands over and
  // reloads once.
  const firstScript = await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL);
  await page.mouse.click(5, 400); // the page is in use: no quiet update
  appendFileSync(SW_FILE, `\n// offline-check ${Date.now()}\n`);
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    await reg?.update();
  });
  const toast = page.getByText("A new version is ready");
  await toast.waitFor({ timeout: 15_000 });
  const waiting = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    return Boolean(reg?.waiting);
  });
  check(waiting, "the new worker waits instead of taking over");
  await page.waitForTimeout(800); // the toast slides in
  const box = await toast.boundingBox();
  check(box !== null && box.y >= 0 && box.y + box.height <= 844, "the toast is on screen");
  await shot("03-update-toast");
  const reloaded = page.waitForEvent("load", { timeout: 15_000 });
  await page.getByRole("button", { name: "Reload" }).click();
  await reloaded;
  const after = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    return {
      waiting: Boolean(reg?.waiting),
      controlled: navigator.serviceWorker.controller !== null,
    };
  });
  check(after.controlled && !after.waiting, "Reload hands over to the new worker and reloads");
  check(firstScript !== undefined, "the page was controlled before the update");
  await shot("04-updated");

  // 3b. A new build found as the app opens, before anything is touched: taken without asking,
  // the page reloads by itself and no toast shows.
  appendFileSync(SW_FILE, `\n// offline-check quiet ${Date.now()}\n`);
  await page.reload();
  const selfReload = page.waitForEvent("load", { timeout: 15_000 }).then(
    () => true,
    () => false
  );
  // The check the browser makes as the page opens, made at once rather than waited for.
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    await reg?.update();
  });
  const reloadedItself = await selfReload;
  await page.waitForTimeout(1000);
  const quiet = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    const toast = document.body.innerText.includes("A new version is ready");
    return { waiting: Boolean(reg?.waiting), toast };
  });
  check(
    reloadedItself && !quiet.waiting && !quiet.toast,
    "a version found at open is taken quietly"
  );

  // 4. The app from the device's store (ticket 10), the API stubbed: the notes render, folders
  // and the archive open in place, back and forward work, and the pull's cursor is kept.
  const app = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const fixture = pullFixture();
  await app.route(
    (url) => url.origin !== base,
    (route) => route.abort()
  );
  await app.route("**/api/sync/pull**", (route) => route.fulfill({ json: fixture.body }));
  // The server's search answers with the note inside the folder, whatever the query: seeing it
  // proves the server's results replace the device's.
  await app.route("**/api/search?**", (route) => route.fulfill({ json: [fixture.body.notes[1]] }));
  await app.route("**/api/auth/get-session", (route) =>
    route.fulfill({
      json: {
        session: { id: "s", userId: "me", expiresAt: "2099-01-01T00:00:00.000Z" },
        user: { id: "me", email: "me@example.com", name: "Me", role: "basic" },
      },
    })
  );
  const ui = await app.newPage();
  ui.on("pageerror", (e) => pageErrors.push(`app: ${e.message}`));
  const uiShot = (name) => ui.screenshot({ path: join(SHOTS, `${name}.png`) });
  await ui.goto(`${base}/`);
  await ui.getByText(FIXTURE_NOTE).waitFor({ timeout: 15_000 });
  check(true, "the notes render from the store");
  const fcp = await ui.evaluate(
    () => performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? -1
  );
  console.log(`  first contentful paint: ${Math.round(fcp)} ms (local build, cold)`);
  const cursor = await ui.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open("noter");
        open.onsuccess = () => {
          const get = open.result.transaction("meta").objectStore("meta").get("syncCursor");
          get.onsuccess = () => resolve(get.result?.value ?? null);
          get.onerror = () => resolve(null);
        };
        open.onerror = () => resolve(null);
      })
  );
  check(cursor === fixture.body.now, "meta.syncCursor is set by the pull");
  const persisted = await ui.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open("noter");
        open.onsuccess = () => {
          const get = open.result.transaction("meta").objectStore("meta").get("storagePersisted");
          get.onsuccess = () => resolve(get.result?.value ?? null);
          get.onerror = () => resolve(null);
        };
        open.onerror = () => resolve(null);
      })
  );
  check(
    typeof persisted === "boolean",
    `the browser was asked to keep the store (answered ${persisted})`
  );
  check(
    (await ui.getByText("An archived note").count()) === 0,
    "archived notes stay out of the grid"
  );
  await uiShot("05-app-root");

  // A marker on the window: it survives only if no page load happened.
  await ui.evaluate(() => {
    window.__shell = true;
  });
  const stillShell = () => ui.evaluate(() => window.__shell === true);
  await ui.getByRole("button", { name: "Open folder Work" }).click();
  await ui.getByText("Inside the folder").waitFor({ timeout: 5_000 });
  check(
    new URL(ui.url()).pathname === `/${fixture.ids.folder}` && (await stillShell()),
    "a folder opens in place, its URL updated"
  );
  check((await ui.getByText(FIXTURE_NOTE).count()) === 0, "the folder shows only its own notes");
  await uiShot("06-app-folder");
  await ui.goBack();
  await ui.getByText(FIXTURE_NOTE).waitFor({ timeout: 5_000 });
  check(new URL(ui.url()).pathname === "/" && (await stillShell()), "back returns to the root");
  await ui.goForward();
  await ui.getByText("Inside the folder").waitFor({ timeout: 5_000 });
  check(await stillShell(), "forward reopens the folder");
  await ui.getByRole("link", { name: "Home" }).click();
  await ui.getByLabel("Archive").click();
  await ui.getByText("An archived note").waitFor({ timeout: 5_000 });
  check(
    new URL(ui.url()).pathname === "/archive" && (await stillShell()),
    "the archive opens in place"
  );
  await uiShot("07-app-archive");

  // Search (ticket 14): the device's results first, the server's replace them.
  await ui.getByRole("link", { name: "Home" }).click();
  await ui.getByText(FIXTURE_NOTE).waitFor({ timeout: 5_000 });
  await ui.getByPlaceholder("Search notes…").fill("shop");
  await ui.getByText("Inside the folder").waitFor({ timeout: 5_000 });
  check(
    (await ui.getByText("Offline — searching notes on this device").count()) === 0,
    "online, the server's search results replace the device's"
  );
  await ui.getByPlaceholder("Search notes…").fill("");

  // Deep links still land: a note's own page, and a note that isn't there.
  await ui.goto(`${base}/note/${fixture.ids.shopping}`);
  await ui.getByPlaceholder("Title").waitFor({ timeout: 15_000 });
  check(
    (await ui.getByPlaceholder("Title").inputValue()) === FIXTURE_NOTE,
    "a note's deep link opens it from the store"
  );
  await uiShot("08-app-note");
  await ui.goto(`${base}/note/${ZERO_ID}`);
  await ui.getByText("Nothing here").waitFor({ timeout: 15_000 });
  check(true, "a missing note says so once the pull has settled");

  // Offline (ticket 12): the worker answers Noter's pages with the shell, which reads the store.
  await ui.goto(`${base}/`);
  await ui.getByText(FIXTURE_NOTE).waitFor({ timeout: 15_000 });
  await ui.waitForFunction(() => navigator.serviceWorker.controller !== null, null, {
    timeout: 15_000,
  });
  await app.setOffline(true);
  await ui.reload();
  await ui.getByText(FIXTURE_NOTE).waitFor({ timeout: 10_000 });
  check(true, "offline, a reload of / paints the notes from the store");
  await uiShot("10-offline-root");
  await ui.goto(`${base}/note/${fixture.ids.shopping}`);
  await ui.getByPlaceholder("Title").waitFor({ timeout: 10_000 });
  check(
    (await ui.getByPlaceholder("Title").inputValue()) === FIXTURE_NOTE,
    "offline, a note's deep link opens it"
  );
  await ui.goto(`${base}/${fixture.ids.folder}`);
  await ui.getByText("Inside the folder").waitFor({ timeout: 10_000 });
  check(true, "offline, a folder's deep link opens it");
  await ui.goto(`${base}/archive`);
  await ui.getByText("An archived note").waitFor({ timeout: 10_000 });
  check(true, "offline, the archive opens");
  const api = await ui.evaluate(async () => {
    const start = performance.now();
    try {
      const res = await fetch("/api/cron/reminders", { cache: "no-store" }); // not stubbed
      return { served: true, status: res.status, ms: performance.now() - start };
    } catch {
      return { served: false, ms: performance.now() - start };
    }
  });
  check(!api.served && api.ms < 2_000, "offline, /api is never answered from a cache");

  // Offline, search runs on the device and says so (the stub goes: it would answer offline).
  await app.unroute("**/api/search?**");
  await ui.goto(`${base}/`);
  await ui.getByPlaceholder("Search notes…").fill("shop");
  await ui.getByText("Offline — searching notes on this device").waitFor({ timeout: 10_000 });
  check(
    (await ui.getByText(FIXTURE_NOTE).count()) > 0 &&
      (await ui.getByText("Inside the folder").count()) === 0,
    "offline, search finds notes on the device and says so"
  );
  await uiShot("12-offline-search");

  // Offline the bell lists reminders from the device (ticket 20): no request of its own.
  await ui.getByRole("button", { name: "Reminders" }).click();
  await ui.getByText("Buy milk").waitFor({ timeout: 10_000 });
  check(
    (await ui.getByText("Upcoming").count()) === 1,
    "offline, the bell lists the device's reminders"
  );
  await ui.keyboard.press("Escape");

  // Offline everything stays editable (ticket 19): an edit is saved on the device, waits in
  // the outbox, and goes once the connection is back. No push stub yet: context routes answer
  // even offline, so the request must fail like a real one.
  await ui.goto(`${base}/note/${fixture.ids.shopping}`);
  await ui.getByText("Offline — changes are saved on this device").waitFor({ timeout: 10_000 });
  check(true, "offline, the banner says changes are saved on the device");
  const editor = ui.locator(".ProseMirror");
  await editor.waitFor({ timeout: 10_000 });
  const title = ui.getByPlaceholder("Title");
  check(
    (await editor.getAttribute("contenteditable")) === "true" && !(await title.isDisabled()),
    "offline, the editor and the title take input"
  );
  await title.fill(`${FIXTURE_NOTE} (edited offline)`);
  await ui.getByText("Offline — 1 change saved on this device").waitFor({ timeout: 10_000 });
  check(true, "offline, the edit waits in the outbox and the banner counts it");
  await uiShot("11-offline-note");

  // Reload offline: the edit is still on the device, still waiting.
  await ui.reload();
  await title.waitFor({ timeout: 10_000 });
  check(
    (await title.inputValue()) === `${FIXTURE_NOTE} (edited offline)` &&
      (await ui.getByText("Offline — 1 change saved on this device").count()) === 1,
    "offline, a reload keeps the edit and its place in the queue"
  );

  // Close it all and come back online in a fresh browser (ticket 22): the device's store is
  // carried over, the queue drains into a small fake server, and the server ends up with the
  // edit. The first context stays offline meanwhile, and goes on below.
  const saved = await app.storageState({ indexedDB: true });
  const later = await browser.newContext({
    viewport: { width: 390, height: 844 },
    storageState: saved,
  });
  const serverNotes = structuredClone(fixture.body.notes);
  const laterPushes = [];
  await later.route("**/api/auth/get-session", (route) =>
    route.fulfill({
      json: {
        session: { id: "s", userId: "me", expiresAt: "2099-01-01T00:00:00.000Z" },
        user: { id: "me", email: "me@example.com", name: "Me", role: "basic" },
      },
    })
  );
  await later.route("**/api/sync/pull**", (route) =>
    route.fulfill({ json: { ...fixture.body, now: new Date().toISOString(), notes: serverNotes } })
  );
  await later.route("**/api/sync/push", async (route) => {
    const body = route.request().postDataJSON();
    laterPushes.push(body);
    const results = body.ops.map(({ opId, op }) => {
      const row = serverNotes.find((n) => n.id === op.id);
      if (op.type === "note.update" && row) {
        Object.assign(row, {
          title: op.title,
          body: op.body,
          backgroundColor: op.backgroundColor,
          updatedAt: new Date().toISOString(),
        });
        return { opId, status: "ok", rows: { notes: [row] } };
      }
      return { opId, status: "ok", rows: {} };
    });
    await route.fulfill({ json: results });
  });
  const reopened = await later.newPage();
  reopened.on("pageerror", (e) => pageErrors.push(`reopened: ${e.message}`));
  await reopened.goto(`${base}/`);
  for (let i = 0; i < 75 && laterPushes.length === 0; i++) await reopened.waitForTimeout(200);
  await reopened.getByText(`${FIXTURE_NOTE} (edited offline)`).waitFor({ timeout: 10_000 });
  const leftInQueue = await reopened.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open("noter");
        open.onsuccess = () => {
          const count = open.result.transaction("outbox").objectStore("outbox").count();
          count.onsuccess = () => resolve(count.result);
        };
      })
  );
  check(
    laterPushes.length >= 1 &&
      serverNotes.find((n) => n.id === fixture.ids.shopping)?.title ===
        `${FIXTURE_NOTE} (edited offline)` &&
      leftInQueue === 0,
    "closed offline, reopened online: the queue drains and the server has the edit"
  );
  await later.close();

  // Back online: the outbox sends it, with the account it belongs to.
  const pushed = [];
  await app.route("**/api/sync/push", async (route) => {
    const body = route.request().postDataJSON();
    pushed.push(body);
    await route.fulfill({
      json: body.ops.map((e) => ({ opId: e.opId, status: "ok", rows: {} })),
    });
  });
  await app.setOffline(false);
  await ui.getByText(/^Offline/).waitFor({ state: "detached", timeout: 15_000 });
  for (let i = 0; i < 50 && pushed.length === 0; i++) await ui.waitForTimeout(200);
  const op = pushed[0]?.ops?.[0]?.op;
  check(
    pushed.length === 1 &&
      pushed[0].userId === fixture.body.userId &&
      op?.type === "note.update" &&
      op.title === `${FIXTURE_NOTE} (edited offline)`,
    "back online, the waiting edit is pushed once, for its account"
  );
  // The stub stays: the real route would answer 401 and sign the page out. The next pull
  // (the fixture's) brings the old title back for the checks below.

  // Reminder notifications (ticket 21): a push shows; one for a reminder deleted offline, with
  // the change still waiting, closes at once. Pushes go straight to the worker over CDP.
  await app.grantPermissions(["notifications"], { origin: base });
  const cdp = await app.newCDPSession(ui);
  const registrations = new Map();
  cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations: list }) => {
    for (const r of list) registrations.set(r.scopeURL, r.registrationId);
  });
  await cdp.send("ServiceWorker.enable");
  for (let i = 0; i < 25 && !registrations.has(`${base}/`); i++) await ui.waitForTimeout(200);
  const pushReminder = async () => {
    await cdp.send("ServiceWorker.deliverPushMessage", {
      origin: base,
      registrationId: registrations.get(`${base}/`),
      data: JSON.stringify({
        reminderId: fixture.ids.reminder,
        noteId: fixture.ids.shopping,
        title: "Buy milk",
        body: FIXTURE_NOTE,
        url: `/note/${fixture.ids.shopping}`,
      }),
    });
    await ui.waitForTimeout(1_000);
    return ui.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      const shown = await reg.getNotifications();
      for (const n of shown) n.close();
      return shown.map((n) => n.title);
    });
  };
  const shown = await pushReminder();
  check(shown.length === 1 && shown[0] === "Buy milk", "a reminder's push shows its notification");
  // The reminder deleted on the device, the change waiting (far in the future: never sent here).
  await ui.evaluate(
    ({ reminderId }) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open("noter");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction("outbox", "readwrite");
          tx.objectStore("outbox").add({
            opId: crypto.randomUUID(),
            entity: "reminder",
            entityId: reminderId,
            op: { type: "reminder.delete", id: reminderId },
            status: "pending",
            attempts: 0,
            nextAttemptAt: Date.now() + 3_600_000,
            createdAt: Date.now(),
          });
          tx.oncomplete = () => {
            open.result.close();
            resolve(null);
          };
        };
      }),
    { reminderId: fixture.ids.reminder }
  );
  check(
    (await pushReminder()).length === 0,
    "a push for a reminder deleted on the device, not yet sent, shows nothing"
  );

  // A server on a newer sync protocol (ticket 15): the page updates and reloads by itself.
  await ui.goto(`${base}/`);
  await ui.getByText(FIXTURE_NOTE).waitFor({ timeout: 15_000 });
  await app.unroute("**/api/sync/pull**");
  await app.route("**/api/sync/pull**", (route) =>
    route.fulfill({ status: 409, json: { upgradeRequired: true } })
  );
  const loads = [];
  ui.on("load", () => loads.push(Date.now()));
  await ui.reload();
  await ui.waitForTimeout(3_000);
  check(
    loads.length >= 2,
    "a 409 upgradeRequired from the pull reloads the page into the new build"
  );
  check((await ui.getByText(FIXTURE_NOTE).count()) > 0, "the store survives the upgrade reload");
  await app.unroute("**/api/sync/pull**");
  await app.route("**/api/sync/pull**", (route) => route.fulfill({ json: fixture.body }));

  // 5. The auth gate (ticket 11): with no answer from the session check, the device's session
  // keeps the app open; an answer that nobody is signed in sends the visitor to sign in.
  await ui.goto(`${base}/`);
  await ui.getByText(FIXTURE_NOTE).waitFor({ timeout: 15_000 });
  // On the context, not the page: the worker's requests only go through the context's routes.
  await app.unroute("**/api/auth/get-session");
  await app.unroute("**/api/sync/pull**");
  await app.route("**/api/auth/get-session", (route) => route.abort("internetdisconnected"));
  await app.route("**/api/sync/pull**", (route) => route.abort("internetdisconnected"));
  const loginRequests = [];
  ui.on("request", (req) => {
    if (req.url().includes("/login?redirect=")) loginRequests.push(req.url());
  });
  await ui.reload();
  await ui.getByText(FIXTURE_NOTE).waitFor({ timeout: 15_000 });
  await ui.waitForTimeout(1_000);
  check(
    loginRequests.length === 0 && new URL(ui.url()).origin === base,
    "no answer from the session check: the app stays open on the device's session"
  );
  check(
    (await ui.locator("header").getByText("M", { exact: true }).count()) > 0,
    "the user menu shows from the snapshot"
  );
  await uiShot("09-app-unreachable-session");

  await app.unroute("**/api/auth/get-session");
  await app.route("**/api/auth/get-session", (route) =>
    route.fulfill({ status: 401, json: { error: "Unauthorized" } })
  );
  const toLogin = ui.waitForRequest((req) => req.url().includes("/login?redirect="), {
    timeout: 15_000,
  });
  await ui.reload().catch(() => {});
  const login = await toLogin.catch(() => null);
  check(
    login !== null && new URL(login.url()).searchParams.get("redirect") === `${base}/`,
    "a 401 from the session check sends the visitor to sign in, coming back here"
  );
  await app.close();

  check(
    pageErrors.length === 0,
    `no page errors${pageErrors.length ? `: ${pageErrors.join(" | ")}` : ""}`
  );
} catch (error) {
  failures.push(String(error));
  console.error(error);
} finally {
  writeFileSync(SW_FILE, swOriginal);
  await browser?.close();
  try {
    process.kill(-server.pid);
  } catch {}
}

console.log(failures.length ? `\n${failures.length} failed` : "\nAll offline checks passed");
process.exit(failures.length ? 1 : 0);
