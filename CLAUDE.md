# Project Guidelines

## Verification

**Do not start the dev server or run the app to verify changes.** Run the type-check instead (`bun tsc --noEmit` or `pnpm type-check` from the relevant package). The user will test the UI manually.

One exception (2026-12-23): Noter's Local First phase 2 tickets may run `pnpm --filter @jf/noter offline:check`, which builds Noter for production, serves it locally and drives it in headless Chromium with the API stubbed. Never the dev server, and never for other apps.

## Commit credit

**Every commit credits Jérémy:** end the message with `Co-Authored-By: Jérémy Farnault <farnaultjeremy@gmail.com>`, after Claude's own trailers (decided 2026-12-28; the past commits were rewritten to carry it the same day). The `commit-msg` hook (`.husky/commit-msg`) adds the line when it's missing, except on Jérémy's own commits.

## Changelog

Every app has a public changelog at `/changelog`, fed by `@jf/changelog` (one file per app in `packages/changelog/src/entries/`, shared-code changes in `shared.ts`).

**A commit that ships a change a user would notice adds its changelog entry in the same commit.**

- One entry per change, not per ticket or commit: a feature split over several tickets gets one entry, with its last ticket.
- Written for portfolio visitors, not developers: what they can now do ("Log a month of spending in one go"), not how the code does it.
- `kind` is `new`, `improved` or `fixed`; `date` is the day it ships. A change to shared code that every app gets is one entry with `apps: "all"`. One that touches a few apps names them all.
- Internal work gets no entry: CI, refactors, migrations, demo fixtures, docs, tooling.

Missed entries are caught up by the `/changelog` skill, which reads the commits after `reviewedThrough` (`changelog-checkpoint.json` at the root: outside the package, so moving it rebuilds nothing).

## Vercel builds

Each app's Ignored Build Step is `scripts/should-build.mjs`: it builds an app only when the commits since its last deployment touch its folder, a workspace package it depends on, a root build file, or a changelog entry it shows (Indexer shows them all). Tests, Markdown and migrations never trigger a build.
