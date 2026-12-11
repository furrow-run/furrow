# Furrow Bench v1

50 office jobs for AI agents, graded by code. The agent works in fake but working business apps (an invoicing
tool, a CRM, a helpdesk and an email inbox, each filled with a fake company) and code checks the app's data
afterwards.

Furrow Bench is Furrow's proof that the runner and the grading work: we run it ourselves and publish the results on
the website's Proof page. It isn't offered for running; the runner opens it only for Furrow's own runs
(`FURROW_INTERNAL=1`). The tasks, graders and apps are here so anyone can read exactly what was run.

| | |
|---|---|
| Tasks | 50: 11 invoicing (Ledgerly), 11 CRM, 10 helpdesk, 10 inbox, 8 across several apps |
| Difficulty | 17 easy, 24 medium, 9 hard |
| Kinds | 38 changes (do the job in the app), 12 questions (answer from the app's data) |
| Mode | tools: the agent gets each app's actions as MCP tools |
| Data | one fixed seed per task, so every agent gets exactly the same jobs |

The full list with the exact instructions each agent gets is in [tasks.json](tasks.json).

## How a task is graded

Each task has starting data (a fake company), instructions, and checks. After the agent says it's done (or runs
out of steps or time), the grader compares the app's data at the start and at the end:

- the job's own checks (the right invoice is paid, the duplicate tickets are merged, the reply is in the thread...)
- for questions, the answer is checked against the right answer worked out from the data (money within 5 cents)
- "nothing else was damaged": any change the job didn't call for fails the task

Pass = every check passed. Score = share of checks passed.

## How Furrow runs it

From this repository (the npm package leaves out the test apps, their tasks and Furrow Bench), Node 22+:

```
npm run setup
cd runner
FURROW_INTERNAL=1 node bin/furrow.mjs run --benchmark --agent "python my_agent.py" --name my-agent --key <Furrow's key>
```

The agent is started once per task. It gets its MCP link (streamable HTTP) as the last argument and in
`FURROW_MCP_URL`, calls `get_task`, uses the app's tools, and calls `submit` (with `answer` for questions). Every
step is recorded; `furrow replay` opens a viewer.

The scripted agent in the tests does every task perfectly, so it shows 50/50:

```
cd runner
FURROW_INTERNAL=1 FAKE_AGENT_MODE=perfect node bin/furrow.mjs run --benchmark --agent "node --import ./register.mjs test/fake-agent.ts" --name fake-perfect
```

## Published results

Furrow Bench v1, run by Furrow (2026-12-09). Live at https://app.furrow.run/proof.

| # | Agent | Passed | Avg score | Tries | Avg steps |
|---|---|---|---|---|---|
| 1 | Claude Opus 5.5 | 86% (43/50) | 0.92 | 1 | 9.1 |
| 2 | GPT-6.2 Astra | 84% (42/50) | 0.94 | 1 | 8.6 |
| 3 | Gemini 4 Argon | 78% (39/50) | 0.90 | 1 | 8.5 |
| 4 | DeepSeek V4 Pro | 68% (34/50) | 0.84 | 1 | 10.0 |
| 5 | Claude Haiku 4.5 | 62% (31/50) | 0.81 | 1 | 8.5 |

Only the summary of each run is uploaded: per task the result, score and which checks failed. A run is published
only if it's Furrow's own, ran exactly these 50 tasks in tools mode and finished every attempt.

## What's in the code

| Folder | What |
|---|---|
| `tasks/benchmark.ts` | the list of 50 task ids |
| `tasks/<world>/*.ts` | one file per task: instructions, starting data, checks, and a scripted perfect run |
| `tasks/kit.ts` | the grader: start vs end data, checks, "nothing else was damaged" |
| `worlds/<world>/src/world/` | each app's data model, seed makers (the fake companies) and actions |
| `sdk/src/world.ts` | the world contract every app serves (copies, reset, state, actions) |
| `runner/` | the runner: copies, MCP link, limits, grading, recordings |

Rebuild `tasks.json` after changing a task: `node --import ../runner/register.mjs make-list.ts` (in this folder).
A version's task list never changes; changes go into a new version.
