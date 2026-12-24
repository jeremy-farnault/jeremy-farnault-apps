// Noter's offline check: a local production build in headless Chromium, the network cut.
//
//   pnpm --filter @jf/noter offline:check [--no-build]
//
// Builds Noter (unless --no-build), serves it with `next start` on a free port, and checks the
// service worker: it activates, the page reloads offline, and a new worker waits for the
// toast's Reload instead of taking over. Screenshots go to apps/noter/screenshots/ (ignored).
// Exits non-zero on a page error or a failed check. Needs no database and no sign-in: it uses
// /changelog, which renders without a session. Allowed by the repo's CLAUDE.md for Noter's
// Local First phase 2 only; never the dev server.

import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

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
  for (const path of ["/api/sync/pull", "/api/reminders"]) {
    const res = await fetch(`${base}${path}`, { redirect: "manual" });
    const body = await res.text();
    check(res.status === 401 && body.includes("Unauthorized"), `${path} signed out is a 401 JSON`);
  }
  const cron = await fetch(`${base}/api/cron/reminders`, { redirect: "manual" });
  check(cron.status === 401, "/api/cron/reminders without its token is a 401, not a redirect");
  for (const path of ["/", "/archive", `/note/${"0".repeat(8)}-0000-4000-8000-${"0".repeat(12)}`]) {
    const res = await fetch(`${base}${path}`, { redirect: "manual" });
    const location = res.headers.get("location") ?? "";
    // A streamed page (it has a loading.tsx) can't change its status once it has started: Next
    // writes the redirect into the payload instead, and the browser follows it.
    const body = res.status === 200 ? await res.text() : "";
    check(
      (res.status >= 300 && res.status < 400 && location.includes("/login")) ||
        /NEXT_REDIRECT;[a-z]+;[^;]*\/login;/.test(body),
      `${path} signed out redirects to sign in`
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

  // 2. Offline, a reload paints the page. Not yet: the worker caches no pages until the
  // navigation fallback (Local First ticket 12), so for now this only reports the gap.
  await context.setOffline(true);
  const offlinePaints = await page
    .reload()
    .then(async () => /changelog/i.test(await page.locator("body").innerText()))
    .catch(() => false);
  if (offlinePaints) check(true, "offline reload paints the page");
  else console.log("– offline reload: not yet (the navigation fallback is ticket 12)");
  await context.setOffline(false);
  await page.goto(`${base}/changelog`);

  // 3. A new build's worker waits and offers to reload; Reload hands over and reloads once.
  const firstScript = await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL);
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
