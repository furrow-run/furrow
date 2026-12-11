// The task format and grading. A task = a job for the agent, the fake company it starts from (seed + optional
// setup), and a grader: code that looks at the copy's data afterwards (and the agent's answer, for questions)
// and returns named checks. Every grade also gets a "nothing else was damaged" check: any change to a record
// the task didn't ask for fails it.
import type { Setup } from "../sdk/src/world.ts";

export type Check = { name: string; passed: boolean; reason: string };

export type GradeInput<D> = { start: D; end: D; answer: string | null };

export type Grade = { passed: boolean; score: number; checks: Check[] };

// One changed record, found by comparing the start and end data.
export type Change = { collection: string; id: string; kind: "added" | "changed" | "removed"; before: any; after: any };

export type Act = (action: string, input: Record<string, unknown>) => Promise<{ result: any } | { error: string }>;

// A scripted agent, for tests: gets the starting data (the perfect agent cheats by reading it) and the actions.
// Returns its answer, for question tasks.
export type ScriptedAgent<D> = (ctx: { start: D; act: Act }) => Promise<string | void>;

export type Task<D = any> = {
  id: string;
  world: string;
  title: string;
  // What the agent is told. Worked out from the starting data, so it can name real customers and invoices.
  instructions: (start: D) => string;
  seed: string;
  seedNumber?: number;
  setup?: Setup;
  difficulty: "easy" | "medium" | "hard";
  tags: string[];
  timeLimitSec: number;
  maxSteps: number;
  // "change": graded on the data. "answer": the agent must also send an answer with submit.
  kind: "change" | "answer";
  // Tasks across apps: the worlds it uses (world is then "suite", the seed is each world's "linked" seed, and the
  // data the grader sees is { world: data }). Setup steps name their world.
  worlds?: string[];
  checks: (g: GradeInput<D>) => Check[];
  // Which changes are part of the job. Anything else counts as damage.
  allowed: (c: Change, g: GradeInput<D>) => boolean;
  // How to split the world's data into records for the damage check.
  records: (d: D) => Record<string, Record<string, unknown>>;
  perfect: ScriptedAgent<D>;
};

export const check = (name: string, passed: boolean, reason: string): Check => ({ name, passed, reason: passed ? "ok" : reason });

export function diff(before: Record<string, Record<string, unknown>>, after: Record<string, Record<string, unknown>>): Change[] {
  const out: Change[] = [];
  for (const collection of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const a = before[collection] ?? {};
    const b = after[collection] ?? {};
    for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!(id in a)) out.push({ collection, id, kind: "added", before: null, after: b[id] });
      else if (!(id in b)) out.push({ collection, id, kind: "removed", before: a[id], after: null });
      else if (JSON.stringify(a[id]) !== JSON.stringify(b[id])) out.push({ collection, id, kind: "changed", before: a[id], after: b[id] });
    }
  }
  return out;
}

const describe = (c: Change) => `${c.collection} ${c.id} ${c.kind}`;

export function grade<D>(task: Task<D>, g: GradeInput<D>): Grade {
  let checks: Check[];
  try {
    checks = task.checks(g);
  } catch (e) {
    checks = [check("grader ran", false, `The grader crashed: ${(e as Error).message}`)];
  }
  const changes = diff(task.records(g.start), task.records(g.end));
  const damage = changes.filter((c) => {
    try {
      return !task.allowed(c, g);
    } catch {
      return true;
    }
  });
  checks.push(
    check(
      "nothing else was damaged",
      damage.length === 0,
      `${damage.length} change(s) the task didn't ask for: ${damage.slice(0, 5).map(describe).join("; ")}${damage.length > 5 ? "…" : ""}`,
    ),
  );
  const passedCount = checks.filter((c) => c.passed).length;
  return { passed: passedCount === checks.length, score: Math.round((passedCount / checks.length) * 1000) / 1000, checks };
}

/* ---------------- Reading answers ---------------- */

// A money or count answer: the first number in the text ("$1,234.50", "about 12 invoices").
export function numberIn(answer: string | null): number | null {
  if (!answer) return null;
  const m = /-?\$?\s*\d[\d,]*(\.\d+)?/.exec(answer);
  if (!m) return null;
  const n = Number(m[0].replace(/[$,\s]/g, ""));
  return Number.isFinite(n) ? n : null;
}

export const sameText = (a: string | null, b: string) => Boolean(a && a.toLowerCase().includes(b.toLowerCase()));
