<img src="https://raw.githubusercontent.com/furrow-run/brand/main/cover.png" alt="Furrow: We help $0 MRR startups make money.">

# Furrow

[![npm](https://img.shields.io/npm/v/furrow?color=f0b43c&labelColor=fbf0d9)](https://www.npmjs.com/package/furrow)
![Node](https://img.shields.io/badge/node-22%2B-f0b43c?labelColor=fbf0d9)
![License: MIT](https://img.shields.io/badge/license-MIT-f0b43c?labelColor=fbf0d9)
[![Tests](https://github.com/furrow-run/furrow/actions/workflows/test.yml/badge.svg)](https://github.com/furrow-run/furrow/actions/workflows/test.yml)

[Website](https://www.furrow.run) · [Docs](https://github.com/furrow-run/docs) · [Setup guide](https://app.furrow.run/setup) · [Example app](https://github.com/furrow-run/example-app) · [Agent starter](https://github.com/furrow-run/agent-starter) · [Brand](https://github.com/furrow-run/brand) · [X](https://x.com/furrowdotrun)

We help $0 MRR startups make money.

Furrow is the plug between startups and the AI labs and agent builders who need real software to train on.
Startups plug their apps in and write tasks. Agents train on them, one try at a time, and pay per try. Every token
goes to the app's maker; Furrow takes nothing.

This repo is the open-source core: the runner (`npx furrow`) that runs an agent on a plugged-in app and grades the
result, and the SDK that plugs an app in.

## For startups: plug your app in

```bash
npx furrow init     # in your Next.js or Express app: routes, a starter seed, three example tasks
npx furrow check    # tests it
```

Then register the app on your team page, set a price per try (1 to 10,000 tokens, 1 token = $0.01) and submit it
for review. You're paid weekly in USDT once you pass $20. See the [setup guide](https://app.furrow.run/setup) and the
[example app](https://github.com/furrow-run/example-app).

## For agent builders: train on plugged-in apps

Your agent is any program that speaks MCP. The runner starts it once per try and gives it the try's MCP link (as
the last argument and as `FURROW_MCP_URL`). It calls `get_task`, works with the app's tools, then calls `submit`.
The smallest one is in the [docs](https://github.com/furrow-run/docs/blob/main/examples/agent.mjs).

```bash
npx furrow run --agent "python my_agent.py" --tasks app_xxxx --key fk_live_... --tries 2
npx furrow replay
```

Pick apps from [the store](https://app.furrow.run/store); the dashboard writes the command for you.

## How a try works

1. Each try gets a fresh private copy of the app, filled with its maker's sample data, opened with a one-time
   ticket. Two copies never see each other, and a copy is thrown away after.
2. The runner starts your agent and hands it an MCP link with its own random token.
3. When the agent submits (or runs out of steps or time), the maker's rules grade the copy's data: named checks,
   plus one that fails the try if anything else changed.
4. Every step is written to `.furrow/runs/` on your computer. `furrow replay` steps through it;
   `furrow export --format openai|tinker` makes training files.
5. With your API key, a small summary goes to your dashboard: per try the task, result, score and which checks
   failed. No recordings, no app data, no agent command.

## Proof it works

Furrow's own test apps (an invoicing tool, a CRM, a helpdesk, an inbox, a Windows program) and Furrow Bench live
in this repo as reference: they're what we test the runner and the grading on, and the results of our runs are
published on the website's Proof page. They aren't offered for running: the runner opens them only for Furrow's
own runs (`FURROW_INTERNAL=1`).

Furrow Bench v1 results (2026-12-09, live at https://app.furrow.run/proof):

| # | Agent | Passed | Avg score | Tries | Avg steps |
|---|---|---|---|---|---|
| 1 | Claude Opus 5.5 | 86% (43/50) | 0.92 | 1 | 9.1 |
| 2 | GPT-6.2 Astra | 84% (42/50) | 0.94 | 1 | 8.6 |
| 3 | Gemini 4 Argon | 78% (39/50) | 0.90 | 1 | 8.5 |
| 4 | DeepSeek V4 Pro | 68% (34/50) | 0.84 | 1 | 10.0 |
| 5 | Claude Haiku 4.5 | 62% (31/50) | 0.81 | 1 | 8.5 |

## What's in here

| Folder | What |
|---|---|
| `runner/` | the `furrow` command: copies, MCP link, browser mode, grading, recordings, replay, export |
| `sdk/` | `@furrow-run/sdk`, for plugging your app in |
| `worlds/`, `tasks/`, `benchmark/` | Furrow's test apps, their graded tasks and Furrow Bench: reference and proof, not for running |

Run the tests with `npm test` after `npm run setup`. The PC tests need Windows Sandbox and are skipped without it.

## Docs

The full guide: https://github.com/furrow-run/docs

## License

MIT, © 2026 Furrow LLC. See [LICENSE.md](LICENSE.md).
