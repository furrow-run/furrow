# Changelog

## 0.2.5

- `furrow init` works in Express apps that use `require` (it writes `furrow/world.cjs`), in Next.js apps without
  TypeScript, and in Next.js apps with `cacheComponents` on. It keeps `#!` and `"use strict"` lines first, and puts the
  app's own port in `furrow.json`.
- `furrow init` says what to do on Vercel and other hosts with several servers.
- `furrow check` only asks "Is the app running?" when nothing answered, and says so when another app answers.
- `@furrow-run/sdk` 0.2.1: `postgresStore` keeps copies in your Postgres, for apps that run on several servers. On
  Vercel, Netlify and AWS Lambda the SDK now says so when copies are only in memory. It can be loaded with `require`,
  and in Express it reads the secret from `.env` by itself. It needs Node 20 or newer.

## 0.2.4

- `furrow init` in an Express app it can't edit by itself now prints the world's import line too, not only
  `furrowExpress`. When it does edit the server file, the import points at the world from that file's folder.
- `furrow init` says "Next.js" or "Express" instead of "next" or "express".

## 0.2.3

- The npm package is down from 43.2 MB and 1,220 files to about 137 KB and 6 files. It holds only the built runner:
  Furrow's own test apps, their tasks, Furrow Bench and the PC mode helper stay in the repo, for Furrow's proof runs.
- Its only dependency is Playwright (for browser mode). Next.js, React and PGlite were only for the test apps.
- Each build starts from an empty `runner/dist`, so old build files no longer end up in the package.
- `furrow init` adds the current `@furrow-run/sdk` version (read from the SDK at build time) instead of `^0.1.0`.
- `furrow --help` lists every command and flag, and `furrow --version` (or `-v`) prints the version.
- The Python add-on's `run()` needs `tasks` (a plugged-in app, like `"app_xxxx"`), like `run()` from JavaScript.
- The runner talks to https://app.furrow.run unless you say otherwise (`--api` or `FURROW_API`). Before, it
  defaulted to a local test server, so commands without `--api` never reached Furrow.

## 0.2.1

- The runner's help, `furrow check`, the agent prompts and the files `furrow init` writes now talk about plugging an app
  into Furrow instead of practice worlds.
- PC mode is only for Furrow's own published proof runs (`FURROW_INTERNAL=1`), like the test apps.
- `run()` from code no longer defaults to every task: say which plugged-in app with `tasks`.
- `@furrow-run/sdk` 0.2.0: same wording changes.

## 0.2.0

Furrow is now the plug between startups and the AI labs and agent builders who train on their apps.

- `furrow run` runs plugged-in apps only: `--tasks app_xxxx --key ...`. There's no default task list any more.
- Furrow's own test apps and Furrow Bench stay in the repo as reference and proof; the runner opens them only for
  Furrow's own published runs (`FURROW_INTERNAL=1`).

## 0.1.0

First release.

- The runner (`npx furrow`): fresh private copies per try, an MCP link per try, step and time limits, grading,
  recordings, `replay`, `export` (json, OpenAI, Tinker), `resume`, `retry`, `cancel`.
- Practice worlds: Ledgerly (30 tasks), Pipeline CRM (31), Helpdesk (29), Inbox (26), tasks across apps (13) and
  Ledgerly Desktop in Windows Sandbox (16).
- Tools, browser and PC mode.
- Furrow Bench v1: 50 tasks, `--benchmark`.
- `@furrow-run/sdk`, `furrow init`, `furrow check` and `furrow push` for plugging in your own app.
- A Python add-on that calls the runner.
