// A run: a list of tasks × tries, played on this computer by a local job queue. Everything about the run lives
// in its folder (.furrow/runs/<runId>/): run.json (the plan and where each attempt is) and one JSON file per
// finished attempt (with every step, for replays). If the runner is stopped, starting it again on the same run
// finishes what's left; attempts that were mid-way start over.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { availableParallelism, freemem } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { TASKS, taskById as builtinTask, type Task } from "../../tasks/index.ts";

// Tasks from plugged-in apps, fetched from the Furrow website before a run (see apps.ts).
const extraTasks = new Map<string, Task>();
export function registerTasks(tasks: Task[]) {
  for (const t of tasks) extraTasks.set(t.id, t);
}
export const taskById = (id: string): Task | null => builtinTask(id) ?? extraTasks.get(id) ?? null;
export const allTasks = (): Task[] => [...TASKS, ...extraTasks.values()];
import { runAttempt } from "./attempt.ts";
import type { AttemptRecord, Engine } from "./engine.ts";
import { OutOfTokens } from "./apps.ts";

export type SlotState = "pending" | "running" | "done";

export type SlotResult = {
  attemptId: string;
  state: AttemptRecord["state"];
  reason: string | null;
  passed: boolean;
  score: number;
  steps: number;
  ms: number;
  failedChecks: string[];
};

export type Slot = { key: string; taskId: string; try: number; state: SlotState; retries: number; result: SlotResult | null };

export type RunFile = {
  id: string;
  createdAt: string;
  updatedAt: string;
  finishedAt: string | null;
  // A name for the agent (shown on the website). The command itself never leaves this computer.
  agentName: string;
  agent: string;
  mode: "tools" | "browser" | "pc";
  tasks: string[];
  tries: number;
  concurrency: number;
  status: "running" | "finished" | "cancelled";
  // Why it stopped early (out of tokens, cancelled).
  note?: string | null;
  slots: Slot[];
  uploadedAt: string | null;
  // The Furrow website the run talks to (for plugged-in apps and uploads). The key is never saved.
  api: string | null;
};

export const furrowHome = () => process.env.FURROW_HOME || join(process.cwd(), ".furrow");
export const runDir = (id: string) => join(furrowHome(), "runs", id);

// How many attempts at once by default: one per core, but leave memory for the agents (about 400 MB each), max 8.
export function defaultConcurrency(): number {
  return Math.max(1, Math.min(8, availableParallelism(), Math.floor(freemem() / (400 * 1024 * 1024))));
}

export function createRun(opts: { tasks: string[]; tries: number; agent: string; agentName?: string; mode?: "tools" | "browser" | "pc"; concurrency?: number; api?: string }): RunFile {
  for (const t of opts.tasks) if (!taskById(t)) throw new Error(`Unknown task: ${t}`);
  const id = `run_${new Date().toISOString().slice(0, 10).replace(/-/g, "")}_${randomBytes(4).toString("hex")}`;
  const slots: Slot[] = [];
  for (const taskId of opts.tasks) for (let i = 1; i <= opts.tries; i++) slots.push({ key: `${taskId}#${i}`, taskId, try: i, state: "pending", retries: 0, result: null });
  const run: RunFile = {
    id,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    finishedAt: null,
    agentName: opts.agentName || "my-agent",
    agent: opts.agent,
    mode: opts.mode ?? "tools",
    tasks: opts.tasks,
    tries: opts.tries,
    concurrency: opts.concurrency ?? defaultConcurrency(),
    status: "running",
    slots,
    uploadedAt: null,
    api: opts.api ?? null,
  };
  saveRun(run);
  return run;
}

export function loadRun(id: string): RunFile {
  const p = join(runDir(id), "run.json");
  if (!existsSync(p)) throw new Error(`No run ${id} in ${furrowHome()}`);
  return JSON.parse(readFileSync(p, "utf8"));
}

// Written to a temp file and renamed, so a crash never leaves a half-written run.json.
export function saveRun(run: RunFile) {
  run.updatedAt = new Date().toISOString();
  mkdirSync(runDir(run.id), { recursive: true });
  const p = join(runDir(run.id), "run.json");
  writeFileSync(`${p}.tmp`, JSON.stringify(run, null, 2));
  renameSync(`${p}.tmp`, p);
}

export function listRuns(): RunFile[] {
  const d = join(furrowHome(), "runs");
  if (!existsSync(d)) return [];
  return readdirSync(d)
    .filter((id) => existsSync(join(d, id, "run.json")))
    .map((id) => loadRun(id))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

// Cancelling from another terminal: a flag file the running queue checks between attempts.
export const cancelFlag = (id: string) => join(runDir(id), "CANCEL");
export function requestCancel(id: string) {
  loadRun(id);
  writeFileSync(cancelFlag(id), new Date().toISOString());
}

// Puts every finished attempt that didn't pass back in the queue.
export function retryFailed(run: RunFile): number {
  let n = 0;
  for (const s of run.slots) {
    if (s.state === "done" && !s.result?.passed) {
      s.state = "pending";
      s.retries++;
      n++;
    }
  }
  if (n) {
    run.status = "running";
    run.finishedAt = null;
    run.uploadedAt = null;
  }
  saveRun(run);
  return n;
}

const resultOf = (rec: AttemptRecord): SlotResult => ({
  attemptId: rec.id,
  state: rec.state,
  reason: rec.reason,
  passed: rec.state === "passed",
  score: rec.grade?.score ?? 0,
  steps: rec.steps.length,
  ms: rec.endedAt ? Date.parse(rec.endedAt) - Date.parse(rec.startedAt) : 0,
  failedChecks: rec.grade?.checks.filter((c) => !c.passed).map((c) => c.name) ?? [],
});

export type Progress = (run: RunFile, slot: Slot) => void;

// Plays every pending slot, a few at a time. Returns when the run is finished or cancelled.
export async function playRun(run: RunFile, engine: Engine, onProgress?: Progress): Promise<RunFile> {
  if (existsSync(cancelFlag(run.id))) {
    run.status = "cancelled";
    saveRun(run);
    return run;
  }
  // Attempts that were mid-way when the runner stopped start over.
  for (const s of run.slots) if (s.state === "running") s.state = "pending";
  run.status = "running";
  run.note = null;
  saveRun(run);

  let cancelled = false;
  const next = () => (cancelled ? undefined : run.slots.find((s) => s.state === "pending"));
  const worker = async () => {
    for (let slot = next(); slot; slot = next()) {
      if (existsSync(cancelFlag(run.id))) {
        cancelled = true;
        break;
      }
      slot.state = "running";
      saveRun(run);
      const task = taskById(slot.taskId)!;
      try {
        const rec = await runAttempt(engine, task, { agent: run.agent, mode: run.mode, resultsDir: runDir(run.id), env: { FURROW_RUN_ID: run.id, FURROW_TRY: String(slot.try) } });
        slot.result = resultOf(rec);
      } catch (e) {
        if (e instanceof OutOfTokens) {
          // Stop the run; this attempt and the rest wait for `furrow resume` after buying tokens.
          slot.state = "pending";
          run.note = e.message;
          cancelled = true;
          saveRun(run);
          break;
        }
        slot.result = { attemptId: "", state: "errored", reason: (e as Error).message, passed: false, score: 0, steps: 0, ms: 0, failedChecks: [] };
      }
      slot.state = "done";
      saveRun(run);
      onProgress?.(run, slot);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, run.concurrency) }, worker));
  if (cancelled || existsSync(cancelFlag(run.id))) {
    run.status = "cancelled";
    run.note = run.note ?? "cancelled";
    for (const s of run.slots) if (s.state === "running") s.state = "pending";
  } else if (run.slots.every((s) => s.state === "done")) {
    run.status = "finished";
    run.finishedAt = new Date().toISOString();
  }
  saveRun(run);
  return run;
}

/* ---------------- Summary ---------------- */

export type Summary = {
  attempts: number;
  done: number;
  passed: number;
  passRate: number;
  avgScore: number;
  avgSteps: number;
  avgSeconds: number;
  byState: Record<string, number>;
  perTask: { taskId: string; attempts: number; passed: number; passRate: number; avgScore: number }[];
  // Which checks failed most, across all attempts.
  failures: { check: string; count: number; tasks: string[] }[];
};

const round = (n: number, d = 3) => Math.round(n * 10 ** d) / 10 ** d;
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export function summarize(run: RunFile): Summary {
  const done = run.slots.filter((s) => s.state === "done" && s.result).map((s) => ({ ...s, r: s.result! }));
  const byState: Record<string, number> = {};
  for (const s of done) byState[s.r.state] = (byState[s.r.state] ?? 0) + 1;
  const perTask = run.tasks.map((taskId) => {
    const mine = done.filter((s) => s.taskId === taskId);
    const passed = mine.filter((s) => s.r.passed).length;
    return { taskId, attempts: mine.length, passed, passRate: round(mine.length ? passed / mine.length : 0), avgScore: round(avg(mine.map((s) => s.r.score))) };
  });
  const fails = new Map<string, { count: number; tasks: Set<string> }>();
  for (const s of done) {
    for (const c of s.r.failedChecks) {
      const f = fails.get(c) ?? { count: 0, tasks: new Set<string>() };
      f.count++;
      f.tasks.add(s.taskId);
      fails.set(c, f);
    }
  }
  const passed = done.filter((s) => s.r.passed).length;
  return {
    attempts: run.slots.length,
    done: done.length,
    passed,
    passRate: round(done.length ? passed / done.length : 0),
    avgScore: round(avg(done.map((s) => s.r.score))),
    avgSteps: round(avg(done.map((s) => s.r.steps)), 1),
    avgSeconds: round(avg(done.map((s) => s.r.ms / 1000)), 1),
    byState,
    perTask,
    failures: [...fails.entries()].map(([check, f]) => ({ check, count: f.count, tasks: [...f.tasks] })).sort((a, b) => b.count - a.count),
  };
}
