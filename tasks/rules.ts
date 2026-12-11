// Tasks written without code, for plugged-in apps (in furrow.tasks.json or on the Furrow website). The answer
// key is a list of simple rules on the app's data ("invoices[id=12].status equals paid"), so no code from a
// stranger ever runs on the computer doing the grading. Compiled into normal tasks here.
import type { Setup } from "../sdk/src/world.ts";
import { check, numberIn, type Change, type Check, type GradeInput, type Task } from "./kit.ts";

export const RULE_OPS = [
  "equals",
  "not_equals",
  "contains",
  "exists",
  "missing",
  "count",
  "greater_than",
  "less_than",
  "unchanged",
  "answer_contains",
  "answer_number",
] as const;
export type RuleOp = (typeof RULE_OPS)[number];

export type Rule = { name?: string; path?: string; op: RuleOp; value?: unknown; tolerance?: number };

export type RuleTask = {
  id: string;
  title: string;
  instructions: string;
  seed: string;
  seedNumber?: number;
  setup?: Setup;
  difficulty: "easy" | "medium" | "hard";
  tags?: string[];
  kind: "change" | "answer";
  checks: Rule[];
  // What the agent may change: "notes" (anything in it), "invoices[id=12]" (that record),
  // "invoices[id=12].status" (only that field), "notes[+]" (only new records). Anything else is damage.
  allow?: string[];
  // Steps that complete the task, used by `furrow check` to prove the task can be done.
  example?: { action: string; input: Record<string, unknown> }[];
  exampleAnswer?: string;
  timeLimitSec?: number;
  maxSteps?: number;
};

/* ---------------- Paths: a.b[key=value].c, a[0], a[*] ---------------- */

type Seg = { key?: string; index?: number; all?: boolean; filter?: { k: string; v: string } };

export function parsePath(path: string): Seg[] | null {
  const segs: Seg[] = [];
  const re = /([A-Za-z_$][\w$-]*)|\[(\d+)\]|\[\*\]|\[([\w$-]+)=([^\]]*)\]|(\.)/gy;
  let m: RegExpExecArray | null;
  let pos = 0;
  while (pos < path.length) {
    re.lastIndex = pos;
    m = re.exec(path);
    if (!m) return null;
    if (m[1] !== undefined) segs.push({ key: m[1] });
    else if (m[2] !== undefined) segs.push({ index: Number(m[2]) });
    else if (m[3] !== undefined) segs.push({ filter: { k: m[3], v: m[4] } });
    else if (m[0] === "[*]") segs.push({ all: true });
    pos = re.lastIndex;
  }
  return segs.length ? segs : null;
}

// Every value the path points at (a filter can match many records).
export function resolve(data: unknown, path: string): unknown[] {
  const segs = parsePath(path);
  if (!segs) return [];
  let cur: unknown[] = [data];
  for (const s of segs) {
    const next: unknown[] = [];
    for (const v of cur) {
      if (v === null || v === undefined) continue;
      if (s.key !== undefined) {
        if (typeof v === "object" && s.key in (v as object)) next.push((v as Record<string, unknown>)[s.key]);
      } else if (s.index !== undefined) {
        if (Array.isArray(v) && s.index < v.length) next.push(v[s.index]);
      } else if (s.all) {
        if (Array.isArray(v)) next.push(...v);
      } else if (s.filter) {
        const list = Array.isArray(v) ? v : [];
        for (const el of list) if (el && typeof el === "object" && String((el as Record<string, unknown>)[s.filter.k]) === s.filter.v) next.push(el);
      }
    }
    cur = next;
  }
  return cur;
}

const same = (a: unknown, b: unknown) => (typeof a === "object" || typeof b === "object" ? JSON.stringify(a) === JSON.stringify(b) : String(a) === String(b));
const describeValue = (v: unknown) => (typeof v === "string" ? `"${v}"` : JSON.stringify(v));

export function ruleName(r: Rule): string {
  if (r.name) return r.name;
  if (r.op === "answer_contains") return `answer mentions ${describeValue(r.value)}`;
  if (r.op === "answer_number") return `answer is ${r.value}`;
  const v = ["exists", "missing", "unchanged"].includes(r.op) ? "" : ` ${describeValue(r.value)}`;
  return `${r.path} ${r.op.replace("_", " ")}${v}`;
}

export function runRule(r: Rule, g: GradeInput<unknown>): Check {
  const name = ruleName(r);
  if (r.op === "answer_contains") return check(name, Boolean(g.answer && g.answer.toLowerCase().includes(String(r.value).toLowerCase())), `answer was ${describeValue(g.answer)}`);
  if (r.op === "answer_number") {
    const n = numberIn(g.answer);
    return check(name, n !== null && Math.abs(n - Number(r.value)) <= (r.tolerance ?? 0.005), `answer was ${describeValue(g.answer)}`);
  }
  const vals = resolve(g.end, r.path ?? "");
  const shown = vals.length === 0 ? "nothing there" : `found ${vals.slice(0, 3).map(describeValue).join(", ")}${vals.length > 3 ? "…" : ""}`;
  switch (r.op) {
    case "equals":
      return check(name, vals.length > 0 && vals.every((v) => same(v, r.value)), shown);
    case "not_equals":
      return check(name, vals.length > 0 && vals.every((v) => !same(v, r.value)), shown);
    case "contains":
      return check(name, vals.some((v) => (Array.isArray(v) ? v.some((x) => same(x, r.value)) : String(v ?? "").toLowerCase().includes(String(r.value).toLowerCase()))), shown);
    case "exists":
      return check(name, vals.length > 0 && vals.every((v) => v !== null && v !== ""), shown);
    case "missing":
      return check(name, vals.length === 0 || vals.every((v) => v === null || v === ""), shown);
    case "count": {
      const n = vals.length === 1 && Array.isArray(vals[0]) ? vals[0].length : vals.length;
      return check(name, n === Number(r.value), `counted ${n}`);
    }
    case "greater_than":
      return check(name, vals.length > 0 && vals.every((v) => Number(v) > Number(r.value)), shown);
    case "less_than":
      return check(name, vals.length > 0 && vals.every((v) => Number(v) < Number(r.value)), shown);
    case "unchanged":
      return check(name, JSON.stringify(resolve(g.start, r.path ?? "")) === JSON.stringify(vals), "it changed");
  }
}

/* ---------------- Records and allowed changes, for any app's data ---------------- */

// Top-level lists of objects with an `id` become collections keyed by id; anything else is one record in "_root".
export function genericRecords(d: unknown): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = { _root: {} };
  if (!d || typeof d !== "object") return { _root: { value: d } };
  for (const [k, v] of Object.entries(d as Record<string, unknown>)) {
    if (Array.isArray(v) && v.every((x) => x && typeof x === "object" && "id" in x)) {
      out[k] = Object.fromEntries(v.map((x) => [String((x as { id: unknown }).id), x]));
    } else out._root[k] = v;
  }
  return out;
}

type Allow = { coll: string; filter?: { k: string; v: string }; field?: string; addOnly?: boolean };

export function parseAllow(s: string): Allow | null {
  const m = /^([\w$-]+)(?:\[(\+|([\w$-]+)=([^\]]*))\])?(?:\.([\w$-]+))?$/.exec(s.trim());
  if (!m) return null;
  return { coll: m[1], addOnly: m[2] === "+", filter: m[3] ? { k: m[3], v: m[4] } : undefined, field: m[5] };
}

function allowedBy(c: Change, a: Allow): boolean {
  if (c.collection === "_root") {
    // A top-level value that isn't a list of records: "settings" allows changing it.
    return c.id === a.coll && !a.filter && !a.addOnly;
  }
  if (c.collection !== a.coll) return false;
  if (a.addOnly) return c.kind === "added";
  if (a.filter) {
    const rec = (c.after ?? c.before) as Record<string, unknown>;
    if (!rec || String(rec[a.filter.k]) !== a.filter.v) return false;
  }
  if (a.field) {
    if (c.kind !== "changed") return false;
    for (const k of new Set([...Object.keys(c.before ?? {}), ...Object.keys(c.after ?? {})])) {
      if (k !== a.field && JSON.stringify(c.before?.[k]) !== JSON.stringify(c.after?.[k])) return false;
    }
  }
  return true;
}

/* ---------------- Checking and compiling ---------------- */

const ID = /^[a-z0-9][a-z0-9-]{1,60}$/;

// Everything wrong with a rule task, in plain words. Empty when it's fine.
export function validateRuleTask(t: unknown, seeds?: string[]): string[] {
  const e: string[] = [];
  const x = t as RuleTask;
  if (!x || typeof x !== "object") return ["The task must be an object."];
  if (typeof x.id !== "string" || !ID.test(x.id)) e.push("id: lowercase letters, numbers and dashes, 2-61 characters.");
  if (typeof x.title !== "string" || !x.title.trim() || x.title.length > 120) e.push("title: 1-120 characters.");
  if (typeof x.instructions !== "string" || !x.instructions.trim() || x.instructions.length > 4000) e.push("instructions: 1-4000 characters.");
  if (typeof x.seed !== "string" || !x.seed) e.push("seed: which starting data to use.");
  else if (seeds && !seeds.includes(x.seed)) e.push(`seed: "${x.seed}" isn't one of the app's seeds (${seeds.join(", ")}).`);
  if (!["easy", "medium", "hard"].includes(x.difficulty)) e.push("difficulty: easy, medium or hard.");
  if (!["change", "answer"].includes(x.kind)) e.push("kind: change or answer.");
  if (!Array.isArray(x.checks) || x.checks.length === 0 || x.checks.length > 30) e.push("checks: 1 to 30 rules.");
  else
    x.checks.forEach((r, i) => {
      if (!RULE_OPS.includes(r?.op)) e.push(`checks[${i}].op: one of ${RULE_OPS.join(", ")}.`);
      else if (!r.op.startsWith("answer_") && (typeof r.path !== "string" || !parsePath(r.path))) e.push(`checks[${i}].path: like invoices[id=12].status.`);
      if (["equals", "not_equals", "contains", "count", "greater_than", "less_than", "answer_contains", "answer_number"].includes(r?.op) && r.value === undefined) e.push(`checks[${i}].value is needed.`);
    });
  if (x.kind === "answer" && Array.isArray(x.checks) && !x.checks.some((r) => r?.op?.startsWith("answer_"))) e.push("A question task needs an answer_contains or answer_number check.");
  if (x.allow !== undefined && (!Array.isArray(x.allow) || x.allow.some((a) => typeof a !== "string" || !parseAllow(a)))) e.push('allow: a list like ["notes[+]", "invoices[id=12].status"].');
  if (x.tags !== undefined && (!Array.isArray(x.tags) || x.tags.some((s) => typeof s !== "string"))) e.push("tags: a list of words.");
  if (x.example !== undefined && (!Array.isArray(x.example) || x.example.some((s) => typeof s?.action !== "string" || typeof s?.input !== "object"))) e.push("example: a list of { action, input } steps.");
  return e;
}

// Turns a rule task into a normal task for a world (an app) called `world`.
export function compileRuleTask(t: RuleTask, world: string): Task<unknown> {
  const allows = (t.allow ?? []).map(parseAllow).filter((a): a is Allow => Boolean(a));
  const limits = { easy: [300, 30], medium: [600, 60], hard: [900, 100] }[t.difficulty];
  return {
    id: `${world}/${t.id}`,
    world,
    title: t.title,
    instructions: () => t.instructions,
    seed: t.seed,
    seedNumber: t.seedNumber,
    setup: t.setup,
    difficulty: t.difficulty,
    tags: t.tags ?? [],
    kind: t.kind,
    timeLimitSec: t.timeLimitSec ?? limits[0],
    maxSteps: t.maxSteps ?? limits[1],
    checks: (g) => t.checks.map((r) => runRule(r, g)),
    allowed: (c) => allows.some((a) => allowedBy(c, a)),
    records: genericRecords,
    perfect: async ({ act }) => {
      for (const s of t.example ?? []) await act(s.action, s.input);
      return t.exampleAnswer;
    },
  };
}
