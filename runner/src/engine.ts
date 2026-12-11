// The attempt engine, on the user's computer. For each attempt it makes a private copy of the world, serves an
// MCP endpoint just for that attempt (/mcp/<attemptId>?token=...), passes every tool call on to the copy (so
// each step is recorded and counted), enforces the step and time limits, and grades the copy when the agent
// submits, quits, or runs out of steps or time. Then the copy is deleted.
import { createServer, type Server } from "node:http";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { worldClient, type WorldAddress, type WorldInfo } from "../../sdk/src/client.ts";
import { diff, grade, type Grade, type Task } from "../../tasks/kit.ts";
import { handleMcp, type Tool, type ToolResult } from "./mcp.ts";
import { LinkedCopies } from "./linked.ts";

export type AttemptState = "waiting" | "running" | "grading" | "passed" | "failed" | "timed_out" | "errored";
export const FINAL: AttemptState[] = ["passed", "failed", "timed_out", "errored"];

// One record that a step added, changed or removed: its full value after (null if removed) and which fields moved.
export type StepChange = { collection: string; id: string; kind: "added" | "changed" | "removed"; fields: string[]; before: unknown; after: unknown };

export type Step = { n: number; at: string; tool: string; input: unknown; ok: boolean; output: unknown; ms: number; changes?: StepChange[] };

export type AttemptRecord = {
  id: string;
  taskId: string;
  world: string;
  mode: "tools" | "browser" | "pc";
  state: AttemptState;
  // Why it ended: "submitted", "agent quit", "step limit", "time limit", or an error.
  reason: string | null;
  startedAt: string;
  endedAt: string | null;
  steps: Step[];
  answer: string | null;
  grade: Grade | null;
  // The copy's data at the start and the end (kept locally for replays; never uploaded).
  startData: unknown;
  endData: unknown;
  // What the agent was told and the tools it had (for replays and training exports).
  taskTitle?: string;
  instructions?: string;
  tools?: Tool[];
};

// Extra tools an attempt can have instead of the world's actions (browser mode, phase 9; PC mode, phase 15).
export type Toolset = {
  tools: () => Tool[];
  call: (name: string, args: Record<string, unknown>) => Promise<ToolResult & { record?: unknown }>;
  close?: () => Promise<void>;
};

type Live = {
  rec: AttemptRecord;
  task: Task;
  worldAddr: WorldAddress;
  copyId: string;
  token: string;
  timer: NodeJS.Timeout | null;
  queue: Promise<unknown>;
  done: Promise<AttemptRecord>;
  resolve: (r: AttemptRecord) => void;
  instructions: string;
  toolset: Toolset | null;
  // Plugged-in apps: the paid ticket this copy was made with, and how often the app failed to answer.
  ticketId: string | null;
  appFailures: number;
  // The copy's records after the last recorded step, to see what each step changed.
  lastRecords: Record<string, Record<string, unknown>>;
  // Tasks across apps: the linked copies (then worldAddr/copyId aren't used).
  linked: LinkedCopies | null;
};

export type EngineOptions = {
  worlds: Record<string, WorldAddress>;
  // The run these attempts belong to (sent with tickets, so app makers can count runs).
  runId?: string;
  port?: number;
  // Called whenever an attempt finishes (graded or errored).
  onFinish?: (rec: AttemptRecord) => void | Promise<void>;
  // Browser mode: makes the toolset for an attempt (phase 9).
  browserToolset?: (opts: { loginUrl: string; attemptId: string }) => Promise<Toolset>;
  // PC mode: the computer-use toolset on a copy's sandbox (phase 15).
  pcToolset?: (opts: { loginUrl: string; attemptId: string }) => Promise<Toolset>;
};

const now = () => new Date().toISOString();
const newId = (p: string) => `${p}_${randomBytes(8).toString("hex")}`;

export class Engine {
  private server: Server | null = null;
  private live = new Map<string, Live>();
  private infos = new Map<string, Promise<WorldInfo>>();
  url = "";

  private opts: EngineOptions;
  private cachedActions = new Map<string, Tool[]>();

  constructor(opts: EngineOptions) {
    this.opts = opts;
  }

  async listen(): Promise<string> {
    this.server = createServer(async (req, res) => {
      let body = "";
      for await (const c of req) body += c;
      const url = new URL(req.url ?? "/", "http://localhost");
      const m = /^\/mcp\/([A-Za-z0-9_]+)$/.exec(url.pathname);
      const a = m ? this.live.get(m[1]) : undefined;
      const given = url.searchParams.get("token") ?? (req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
      if (!a || !sameToken(given, a.token)) {
        res.writeHead(a ? 401 : 404, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: a ? "Wrong or missing token." : "No such attempt." }));
        return;
      }
      const out = await handleMcp(req.method ?? "GET", body, {
        serverName: `furrow-${a.rec.world}`,
        instructions: `You are doing a task in ${a.rec.world}, an app. Call get_task first, then use the tools, then call submit when you're done.`,
        tools: () => this.toolsFor(a),
        call: (name, args) => this.call(a, name, args),
      });
      res.writeHead(out.status, out.headers ?? {});
      res.end(out.body ?? "");
    });
    await new Promise<void>((r) => this.server!.listen(this.opts.port ?? 0, "127.0.0.1", r));
    const port = (this.server.address() as { port: number }).port;
    this.url = `http://127.0.0.1:${port}`;
    return this.url;
  }

  private info(world: string): Promise<WorldInfo> {
    if (!this.infos.has(world)) {
      const p = worldClient(this.world(world)).info();
      p.catch(() => this.infos.delete(world));
      this.infos.set(world, p);
    }
    return this.infos.get(world)!;
  }

  private world(name: string): WorldAddress {
    const w = this.opts.worlds[name];
    if (!w) throw new Error(`World ${name} isn't available on this computer.`);
    return w;
  }

  // Makes the copy and the endpoint. The time limit starts now.
  async start(task: Task, mode: "tools" | "browser" | "pc" = "tools"): Promise<{ id: string; link: string; done: Promise<AttemptRecord> }> {
    if (!this.server) await this.listen();
    if (task.worlds) return this.startLinked(task, mode);
    const worldAddr = this.world(task.world);
    const info = await this.info(task.world);
    this.cachedActions.set(task.world, info.actions.map((x) => ({ name: x.name, description: x.description, inputSchema: x.input as Record<string, unknown> })));
    for (const x of info.actions) this.readOnly.set(`${task.world}|${x.name}`, Boolean(x.readOnly));
    const client = worldClient(worldAddr);
    const { copyId, loginUrl, ticketId } = await client.makeCopy(task.seed, task.seedNumber ?? 1, task.setup ?? [], { taskId: task.id, runId: this.opts.runId });
    const { start } = await client.state(copyId);
    const id = newId("att");
    let resolve!: (r: AttemptRecord) => void;
    const done = new Promise<AttemptRecord>((r) => (resolve = r));
    const a: Live = {
      rec: { id, taskId: task.id, world: task.world, mode, state: "waiting", reason: null, startedAt: now(), endedAt: null, steps: [], answer: null, grade: null, startData: start, endData: null },
      task,
      worldAddr,
      copyId,
      token: randomBytes(24).toString("base64url"),
      timer: null,
      queue: Promise.resolve(),
      done,
      resolve,
      instructions: task.instructions(start),
      toolset: null,
      ticketId: ticketId ?? null,
      appFailures: 0,
      lastRecords: task.records(start),
      linked: null,
    };
    if (mode === "browser") {
      if (!this.opts.browserToolset) throw new Error("Browser mode isn't available.");
      a.toolset = await this.opts.browserToolset({ loginUrl, attemptId: id });
    }
    if (mode === "pc") {
      if (!this.opts.pcToolset) throw new Error("PC mode isn't available.");
      a.toolset = await this.opts.pcToolset({ loginUrl, attemptId: id });
    }
    a.rec.taskTitle = task.title;
    a.rec.instructions = a.instructions;
    a.rec.tools = this.toolsFor(a);
    a.timer = setTimeout(() => void this.finish(a, "time limit"), task.timeLimitSec * 1000);
    this.live.set(id, a);
    return { id, link: `${this.url}/mcp/${id}?token=${a.token}`, done };
  }

  // A task across apps: a linked copy in each world, every world's actions as `<world>_<action>`.
  private async startLinked(task: Task, mode: "tools" | "browser" | "pc"): Promise<{ id: string; link: string; done: Promise<AttemptRecord> }> {
    if (mode !== "tools") throw new Error("Tasks across apps run in tools mode.");
    const tools: Tool[] = [];
    for (const w of task.worlds!) {
      const info = await this.info(w);
      for (const x of info.actions) {
        if (x.name.startsWith("_")) continue;
        tools.push({ name: `${w}_${x.name}`, description: `[${info.title}] ${x.description}`, inputSchema: x.input as Record<string, unknown> });
        this.readOnly.set(`${task.world}|${w}_${x.name}`, Boolean(x.readOnly));
      }
    }
    this.cachedActions.set(task.id, tools);
    const linked = await LinkedCopies.make(this.opts.worlds, task.worlds!, task.seed, task.seedNumber ?? 1, (task.setup ?? []) as never);
    const { start } = await linked.state();
    const id = newId("att");
    let resolve!: (r: AttemptRecord) => void;
    const done = new Promise<AttemptRecord>((r) => (resolve = r));
    const a: Live = {
      rec: { id, taskId: task.id, world: task.world, mode, state: "waiting", reason: null, startedAt: now(), endedAt: null, steps: [], answer: null, grade: null, startData: start, endData: null },
      task,
      worldAddr: linked.copies[0].addr,
      copyId: "",
      token: randomBytes(24).toString("base64url"),
      timer: null,
      queue: Promise.resolve(),
      done,
      resolve,
      instructions: task.instructions(start),
      toolset: null,
      ticketId: null,
      appFailures: 0,
      lastRecords: task.records(start),
      linked,
    };
    a.rec.taskTitle = task.title;
    a.rec.instructions = a.instructions;
    a.rec.tools = this.toolsFor(a);
    a.timer = setTimeout(() => void this.finish(a, "time limit"), task.timeLimitSec * 1000);
    this.live.set(id, a);
    return { id, link: `${this.url}/mcp/${id}?token=${a.token}`, done };
  }

  get(id: string): AttemptRecord | null {
    return this.live.get(id)?.rec ?? null;
  }

  // Ends an attempt from outside (the agent's process quit, the run was cancelled). It's still graded.
  end(id: string, reason: string): Promise<AttemptRecord> | null {
    const a = this.live.get(id);
    if (!a) return null;
    void this.finish(a, reason);
    return a.done;
  }

  private toolsFor(a: Live): Tool[] {
    const base: Tool[] = [
      { name: "get_task", description: "The task you have to do: what to do, and whether you must answer a question.", inputSchema: { type: "object", properties: {} } },
      {
        name: "submit",
        description: "Call when you're done. For a question, put your answer in `answer`. After this the attempt is graded and no more tools work.",
        inputSchema: { type: "object", properties: { answer: { type: "string", description: "Your answer, if the task asks a question" } } },
      },
    ];
    // The world's own actions (loaded in start()), or the browser tools.
    if (a.toolset) return [...a.toolset.tools(), ...base];
    if (a.linked) return [...(this.cachedActions.get(a.task.id) ?? []), ...base];
    return [...(this.cachedActions.get(a.rec.world) ?? []).filter((t) => !t.name.startsWith("_")), ...base];
  }

  private call(a: Live, name: string, args: Record<string, unknown>): Promise<ToolResult> {
    // One call at a time per attempt, in order.
    const run = a.queue.then(() => this.callNow(a, name, args));
    a.queue = run.catch(() => {});
    return run;
  }

  private async callNow(a: Live, name: string, args: Record<string, unknown>): Promise<ToolResult> {
    if (FINAL.includes(a.rec.state) || a.rec.state === "grading") return { text: `This attempt has ended (${a.rec.state}).`, isError: true };
    if (a.rec.state === "waiting") a.rec.state = "running";
    if (name === "get_task") {
      return {
        text: JSON.stringify({
          task: a.task.title,
          instructions: a.instructions,
          kind: a.task.kind === "answer" ? "question: answer it with submit({ answer })" : "do the job in the app, then call submit()",
          max_steps: a.task.maxSteps,
          time_limit_seconds: a.task.timeLimitSec,
        }),
      };
    }
    if (name === "submit") {
      a.rec.answer = typeof args.answer === "string" ? args.answer : null;
      const rec = await this.finishNow(a, "submitted");
      return { text: JSON.stringify({ ok: true, message: "Submitted. The attempt is being graded.", state: rec.state }) };
    }
    if (a.rec.steps.length >= a.task.maxSteps) {
      void this.finishNow(a, "step limit");
      return { text: `Out of steps (${a.task.maxSteps}). The attempt has ended.`, isError: true };
    }
    const t = Date.now();
    let res: ToolResult & { record?: unknown };
    if (a.toolset) {
      res = await a.toolset.call(name, args).catch((e) => ({ text: (e as Error).message, isError: true }));
    } else if (a.linked) {
      const out = await a.linked.act(name, args).catch((e) => {
        a.appFailures++;
        return { error: `The app didn't answer: ${(e as Error).message}` };
      });
      res = !out ? { text: `Unknown tool "${name}".`, isError: true } : "error" in out ? { text: out.error, isError: true } : { text: JSON.stringify(out.result) };
    } else {
      const known = !name.startsWith("_") && this.cachedActions.get(a.rec.world)?.some((x) => x.name === name);
      if (!known) res = { text: `Unknown tool "${name}".`, isError: true };
      else {
        const out = await worldClient(a.worldAddr)
          .act(a.copyId, name, args)
          .catch((e) => {
            a.appFailures++;
            return { error: `The app didn't answer: ${(e as Error).message}` };
          });
        res = "error" in out ? { text: out.error, isError: true } : { text: JSON.stringify(out.result) };
      }
    }
    const step: Step = { n: a.rec.steps.length + 1, at: now(), tool: name, input: args, ok: !res.isError, output: res.record ?? safeJson(res.text), ms: Date.now() - t };
    // What changed in the data: after every browser step, and after every action that can change things.
    const readOnly = this.readOnly.get(`${a.rec.world}|${name}`);
    if (a.toolset || (!res.isError && !readOnly)) step.changes = await this.changesSince(a);
    a.rec.steps.push(step);
    return res;
  }

  private readOnly = new Map<string, boolean>();

  private async changesSince(a: Live): Promise<StepChange[]> {
    try {
      const { data } = a.linked ? await a.linked.state() : await worldClient(a.worldAddr).state(a.copyId);
      const now = a.task.records(data);
      const out = diff(a.lastRecords, now).map((c) => ({
        collection: c.collection,
        id: c.id,
        kind: c.kind,
        fields: c.kind === "changed" ? Object.keys({ ...(c.before as object), ...(c.after as object) }).filter((k) => JSON.stringify((c.before as Record<string, unknown>)[k]) !== JSON.stringify((c.after as Record<string, unknown>)[k])) : [],
        before: c.before,
        after: c.after,
      }));
      a.lastRecords = now;
      return out;
    } catch {
      return [];
    }
  }

  private finish(a: Live, reason: string): Promise<AttemptRecord> {
    const run = a.queue.then(() => this.finishNow(a, reason));
    a.queue = run.catch(() => {});
    return run;
  }

  // Grades the copy and deletes it. Safe to call more than once.
  private async finishNow(a: Live, reason: string): Promise<AttemptRecord> {
    if (a.rec.state === "grading" || FINAL.includes(a.rec.state)) return a.done;
    if (a.timer) clearTimeout(a.timer);
    a.rec.state = "grading";
    a.rec.reason = reason;
    const client = worldClient(a.worldAddr);
    try {
      const { start, data } = a.linked ? await a.linked.state() : await client.state(a.copyId);
      a.rec.endData = data;
      a.rec.grade = grade(a.task, { start, end: data, answer: a.rec.answer });
      a.rec.state = reason === "step limit" || reason === "time limit" ? "timed_out" : a.rec.grade.passed ? "passed" : "failed";
    } catch (e) {
      a.rec.state = "errored";
      a.rec.reason = `Couldn't grade: ${(e as Error).message}`;
    }
    a.rec.endedAt = now();
    if (a.linked) await a.linked.delete();
    else await client.deleteCopy(a.copyId).catch(() => {});
    if (a.ticketId && a.worldAddr.report) {
      const appBroke = a.rec.state === "errored" || a.appFailures > 0;
      await a.worldAddr
        .report(a.ticketId, { result: a.rec.state, reason: a.rec.reason ?? undefined, appBroke, failedChecks: a.rec.grade?.checks.filter((c) => !c.passed).map((c) => c.name) ?? [] })
        .catch((e) => console.error(`Couldn't report ticket ${a.ticketId}: ${(e as Error).message}`));
    }
    await a.toolset?.close?.().catch(() => {});
    try {
      await this.opts.onFinish?.(a.rec);
    } finally {
      a.resolve(a.rec);
    }
    return a.rec;
  }

  // Attempts that haven't finished yet.
  open(): AttemptRecord[] {
    return [...this.live.values()].map((a) => a.rec).filter((r) => !FINAL.includes(r.state));
  }

  forget(id: string) {
    const a = this.live.get(id);
    if (a && FINAL.includes(a.rec.state)) this.live.delete(id);
  }

  async close() {
    for (const a of this.live.values()) if (a.timer) clearTimeout(a.timer);
    await new Promise<void>((r) => (this.server ? this.server.close(() => r()) : r()));
    this.server = null;
  }
}

function sameToken(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
