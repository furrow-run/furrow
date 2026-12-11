// The `furrow` command. Everything runs on this computer; only summaries are uploaded.
//
//   furrow run --agent "<command>" --tasks app_xxxx --key fk_live_...   a plugged-in app from the store
//   (Furrow's own test apps and --benchmark are for Furrow's published proof runs: FURROW_INTERNAL=1)
//   furrow run --agent "<command>" --tasks app_xxxx[/<task id>],... [--tries 1] [--mode tools|browser] --key ...
//              [--concurrency N] [--name my-agent] [--key fk_live_...] [--api https://...]
//   furrow resume <runId>      finish a run that was stopped
//   furrow retry <runId>       run the attempts that didn't pass again
//   furrow cancel <runId>      stop a run (from another terminal)
//   furrow runs                list runs on this computer
//   furrow show <runId>        a run's summary
//   furrow upload <runId>      upload a run's summary to the Furrow website
//   furrow tasks               list tasks
//   furrow replay [runId]      open the local replay viewer (recordings never leave this computer)
//   furrow export <runId> --format json|openai|tinker [--out folder]   training files
//
// For app makers (plugging their app in):
//   furrow init                add Furrow to this app (Next.js or Express)
//   furrow check               check the app is ready to plug into Furrow (it must be running)
//   furrow push --app <appId> --key ...   upload furrow.tasks.json to the app on the Furrow website
//
// Plugged-in apps in a run: --tasks app_xxxx (all its tasks) or app_xxxx/<task id>. Needs --key.
import { TASKS } from "../../tasks/index.ts";
import type { WorldAddress } from "../../sdk/src/client.ts";
import { Engine } from "./engine.ts";
import { startLocalWorlds } from "./local-worlds.ts";
import { allTasks, taskById, createRun, listRuns, loadRun, playRun, registerTasks, requestCancel, retryFailed, summarize, type RunFile } from "./run.ts";
import { uploadRun } from "./upload.ts";
import { appWorld, fetchApp, isAppWorld, pushTasks } from "./apps.ts";
import { init } from "./init.ts";
import { checkApp, readConfig } from "./check.ts";
import { browserToolset, closeBrowser } from "./browser.ts";
import { PC_WORLDS, isPcWorld, pcToolset, sandboxCheck, servePcWorld } from "./pc.ts";
import { WORLD_DEFS } from "../../tasks/worlds.ts";
import { BENCHMARK } from "../../tasks/benchmark.ts";
import { startWorldApp, type WorldApp } from "./world-apps.ts";
import { join } from "node:path";
import { runDir } from "./run.ts";
import { exportRun, replayServer } from "./replay.ts";
import { mkdirSync, writeFileSync } from "node:fs";
import runnerPkg from "../package.json" with { type: "json" };

type Flags = Record<string, string | true>;

function parse(argv: string[]): { cmd: string; args: string[]; flags: Flags } {
  const [cmd = "help", ...rest] = argv;
  const args: string[] = [];
  const flags: Flags = {};
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a.startsWith("--")) {
      const [k, v] = a.slice(2).split("=", 2);
      if (v !== undefined) flags[k] = v;
      else if (rest[i + 1] !== undefined && !rest[i + 1].startsWith("--")) flags[k] = rest[++i];
      else flags[k] = true;
    } else args.push(a);
  }
  return { cmd, args, flags };
}

const str = (f: Flags, k: string) => (typeof f[k] === "string" ? (f[k] as string) : undefined);
// Quiet when used from code (the JS import); the result is returned instead of printed.
let quiet = false;
export const setQuiet = (q: boolean) => void (quiet = q);
const say = (s: string) => void (quiet || process.stdout.write(`${s}\n`));
let lastRun: RunFile | null = null;
export const lastRunResult = () => lastRun;
const pct = (n: number) => `${Math.round(n * 100)}%`;

export function pickTasks(spec: string): string[] {
  // "all" = every task that runs in tools mode; PC worlds' tasks are picked by name (--tasks desktop).
  if (spec === "all") return TASKS.filter((t) => !isPcWorld(t.world)).map((t) => t.id);
  const all = allTasks();
  const out: string[] = [];
  for (const part of spec.split(",").map((s) => s.trim()).filter(Boolean)) {
    if (part.startsWith("tag:")) out.push(...all.filter((t) => t.tags.includes(part.slice(4))).map((t) => t.id));
    else if (part.includes("/")) out.push(part);
    else out.push(...all.filter((t) => t.world === part).map((t) => t.id));
  }
  return [...new Set(out)];
}

// Furrow's own test apps (Ledgerly, the CRM, the helpdesk, the inbox, Ledgerly Desktop) and Furrow Bench are for
// Furrow's own proof runs, whose results are published. Everyone else runs plugged-in apps. FURROW_INTERNAL=1 opens them.
export const internal = () => process.env.FURROW_INTERNAL === "1";
const TEST_APPS_CLOSED =
  "Furrow's own test apps and Furrow Bench are for Furrow's published proof runs, not for running. Run a plugged-in app: --tasks app_xxxx --key fk_live_... (see the store on the website).";
const PC_CLOSED = "PC mode is only for Furrow's own published proof runs. Plugged-in apps run in tools or browser mode: --mode tools|browser.";

const apiOf = (flags: Flags, run?: RunFile) => str(flags, "api") ?? process.env.FURROW_API ?? run?.api ?? "https://app.furrow.run";
const keyOf = (flags: Flags) => str(flags, "key") ?? process.env.FURROW_API_KEY;

// Fetches plugged-in apps' tasks and addresses from the website.
async function loadApps(appIds: string[], flags: Flags, run?: RunFile): Promise<Record<string, WorldAddress>> {
  const out: Record<string, WorldAddress> = {};
  if (!appIds.length) return out;
  const key = keyOf(flags);
  if (!key) throw new Error("Plugged-in apps need your API key: --key fk_live_... (or FURROW_API_KEY).");
  const base = apiOf(flags, run);
  for (const id of new Set(appIds)) {
    const { app, tasks } = await fetchApp(base, key, id);
    registerTasks(tasks);
    out[app.id] = appWorld(base, key, app);
  }
  return out;
}

async function play(run: RunFile, flags: Flags): Promise<RunFile> {
  // Tasks across apps ("suite/...") need each of their worlds.
  const names = [...new Set(run.tasks.flatMap((t) => (t.startsWith("suite/") ? (taskById(t)?.worlds ?? []) : [t.split("/")[0]])))];
  const apps = await loadApps(names.filter(isAppWorld), flags, run);
  const own = names.filter((n) => !isAppWorld(n));
  if (own.length && !internal()) throw new Error(TEST_APPS_CLOSED);
  // PC worlds (Windows programs) run only in PC mode, and PC mode runs only PC worlds.
  const pc = run.mode === "pc";
  if (pc && !internal()) throw new Error(PC_CLOSED);
  const pcNames = own.filter(isPcWorld);
  if (pc && pcNames.length !== own.length) throw new Error(`PC mode is for PC worlds only (${Object.keys(PC_WORLDS).join(", ")}).`);
  if (!pc && pcNames.length) throw new Error(`${pcNames.join(", ")} tasks run in PC mode: add --mode pc.`);
  if (pc) {
    const check = sandboxCheck();
    if (!check.ok) throw new Error(check.why);
  }
  // Browser mode needs the worlds' real screens: start their apps. Tools mode serves them in this process.
  const browser = run.mode === "browser";
  const worldApps: WorldApp[] = browser ? await Promise.all(own.map((n) => startWorldApp(n, say))) : [];
  const pcServed = pc ? await Promise.all(own.map((n) => servePcWorld(WORLD_DEFS[n], { log: say }))) : [];
  const worlds = browser
    ? { worlds: Object.fromEntries(own.map((n, i) => [n, { url: worldApps[i].url, secret: worldApps[i].secret }])), close: async () => void (await Promise.all(worldApps.map((w) => w.stop()))) }
    : pc
      ? { worlds: Object.fromEntries(own.map((n, i) => [n, { url: pcServed[i].url, secret: pcServed[i].secret, copyTimeoutMs: pcServed[i].copyTimeoutMs }])), close: async () => void (await Promise.all(pcServed.map((w) => w.close()))) }
      : await startLocalWorlds(own);
  // Windows runs one sandbox at a time.
  if (pc) run.concurrency = 1;
  const screensDir = join(runDir(run.id), "screens");
  const engine = new Engine({
    worlds: { ...worlds.worlds, ...apps },
    runId: run.id,
    browserToolset: browser ? browserToolset({ screensDir }) : undefined,
    pcToolset: pc ? pcToolset({ screensDir }) : undefined,
  });
  await engine.listen();
  // Ctrl+C: stop cleanly; `furrow resume` finishes the run later.
  let stopping = false;
  const onSigint = () => {
    if (stopping) process.exit(130);
    stopping = true;
    say("\nStopping. Run `furrow resume " + run.id + "` to finish later.");
    process.exit(130);
  };
  process.on("SIGINT", onSigint);
  const total = run.slots.length;
  say(`Run ${run.id}: ${total} attempts, ${run.concurrency} at a time, ${run.mode} mode.`);
  // With a key, progress goes up as it happens (at most every 2 seconds), so the dashboard fills in live.
  const key = keyOf(flags);
  let lastSent = 0;
  let sending: Promise<unknown> = Promise.resolve();
  const live = (r: RunFile, force = false) => {
    if (!key || (!force && Date.now() - lastSent < 2000)) return;
    lastSent = Date.now();
    sending = sending.then(() => uploadRun(r, { api: apiOf(flags, r), key }).catch(() => {}));
  };
  live(run, true);
  try {
    run = await playRun(run, engine, (r, slot) => {
      const done = r.slots.filter((s) => s.state === "done").length;
      say(`  [${done}/${total}] ${slot.taskId} #${slot.try}: ${slot.result?.state}${slot.result?.passed ? "" : ` (score ${slot.result?.score})`}`);
      live(r);
    });
    await sending;
  } finally {
    process.off("SIGINT", onSigint);
    await engine.close();
    await closeBrowser();
    await worlds.close();
  }
  printSummary(run);
  if (run.note && run.status === "cancelled") say(`\nStopped: ${run.note}\nFinish it later with: furrow resume ${run.id}`);
  if (key && run.status === "finished") await doUpload(run, key, flags);
  else if (key) await uploadRun(run, { api: apiOf(flags, run), key }).catch(() => {});
  return run;
}

async function doUpload(run: RunFile, key: string, flags: Flags) {
  const api = apiOf(flags, run);
  const res = await uploadRun(run, { api, key });
  if (res.ok) say(`Uploaded the summary (${res.bytes} bytes)${res.url ? `: ${res.url}` : ""}`);
  else {
    say(`Upload failed: ${res.error}`);
    process.exitCode = 1;
  }
}

function printSummary(run: RunFile) {
  const s = summarize(run);
  say(`\n${run.id} · ${run.status} · ${s.done}/${s.attempts} attempts`);
  say(`Passed ${s.passed} (${pct(s.passRate)}) · average score ${s.avgScore} · ${s.avgSteps} steps · ${s.avgSeconds}s each`);
  for (const t of s.perTask) say(`  ${pct(t.passRate).padStart(4)}  ${t.taskId} (${t.passed}/${t.attempts})`);
  if (s.failures.length) {
    say("Most failed checks:");
    for (const f of s.failures.slice(0, 5)) say(`  ${f.count}× ${f.check}`);
  }
}

export async function main(argv: string[]) {
  const { cmd, args, flags } = parse(argv);
  switch (cmd) {
    case "--version":
    case "-v":
      say(runnerPkg.version);
      return;
    case "run": {
      const agent = str(flags, "agent");
      if (!agent) throw new Error('Say how to start your agent: --agent "python my_agent.py"');
      // --benchmark: exactly Furrow Bench's tasks, tools mode (what the leaderboard counts).
      if (flags.benchmark && (str(flags, "tasks") || (str(flags, "mode") ?? "tools") !== "tools")) throw new Error("--benchmark runs its own task list in tools mode; leave out --tasks and --mode.");
      if (flags.benchmark && !internal()) throw new Error(TEST_APPS_CLOSED);
      if (str(flags, "mode") === "pc" && !internal()) throw new Error(PC_CLOSED);
      const given = str(flags, "tasks");
      if (!given && !flags.benchmark) throw new Error("Say which plugged-in app to run: --tasks app_xxxx --key fk_live_... (see the store on the website).");
      const spec = flags.benchmark ? BENCHMARK.tasks.join(",") : given!;
      // Plugged-in apps' tasks come from the website first.
      const appIds = spec.split(",").map((p) => p.trim().replace(/^app:/, "").split("/")[0]).filter(isAppWorld);
      await loadApps(appIds, flags);
      const tasks = pickTasks(spec.replace(/(^|,)\s*app:/g, "$1"));
      if (!tasks.length) throw new Error("No tasks matched.");
      const conc = Number(str(flags, "concurrency"));
      const run = createRun({
        tasks,
        tries: Math.max(1, Number(str(flags, "tries") ?? 1) || 1),
        agent,
        agentName: str(flags, "name"),
        // PC worlds' tasks are PC mode even without --mode.
        mode: (["tools", "browser", "pc"] as const).find((m) => m === str(flags, "mode")) ?? (tasks.every((t) => isPcWorld(t.split("/")[0])) ? "pc" : "tools"),
        concurrency: Number.isInteger(conc) && conc > 0 ? conc : undefined,
        api: appIds.length || keyOf(flags) ? apiOf(flags) : undefined,
      });
      lastRun = await play(run, flags);
      if (flags.json) process.stdout.write(`${JSON.stringify(resultJson(lastRun))}\n`);
      return;
    }
    case "resume":
      lastRun = await play(loadRun(args[0]), flags);
      if (flags.json) process.stdout.write(`${JSON.stringify(resultJson(lastRun))}\n`);
      return;
    case "retry": {
      const run = loadRun(args[0]);
      const n = retryFailed(run);
      say(`${n} attempt(s) to run again.`);
      if (n) await play(run, flags);
      return;
    }
    case "cancel":
      requestCancel(args[0]);
      say(`Asked run ${args[0]} to stop after the attempts that are running now.`);
      return;
    case "runs":
      for (const r of listRuns()) {
        const s = summarize(r);
        say(`${r.id}  ${r.status.padEnd(9)} ${s.done}/${s.attempts}  passed ${pct(s.passRate)}  ${r.agentName}`);
      }
      return;
    case "show":
      printSummary(loadRun(args[0]));
      return;
    case "upload": {
      const key = str(flags, "key") ?? process.env.FURROW_API_KEY;
      if (!key) throw new Error("Pass --key (make one on the Furrow website: your team → API keys).");
      await doUpload(loadRun(args[0]), key, flags);
      return;
    }
    case "tasks":
      for (const t of TASKS) say(`${t.id.padEnd(40)} ${t.difficulty.padEnd(7)} ${t.title}`);
      return;
    case "replay": {
      const port = Number(str(flags, "port") ?? 3060);
      const { url } = await replayServer(port);
      say(`Replays: ${url}${args[0] ? `/run/${args[0]}` : ""}  (Ctrl+C to stop)`);
      await new Promise(() => {});
      return;
    }
    case "export": {
      const run = loadRun(args[0]);
      const format = (str(flags, "format") ?? "json") as "json" | "openai" | "tinker";
      if (!["json", "openai", "tinker"].includes(format)) throw new Error("--format json, openai or tinker");
      const out = str(flags, "out") ?? process.cwd();
      mkdirSync(out, { recursive: true });
      for (const f of exportRun(run, format)) {
        writeFileSync(join(out, f.name), f.body);
        say(`wrote ${join(out, f.name)}`);
      }
      return;
    }
    case "init": {
      const res = init(process.cwd(), { url: str(flags, "url") });
      say(`Furrow added to this ${res.framework === "next" ? "Next.js" : "Express"} app.`);
      for (const f of res.files) say(`  wrote ${f}`);
      say("\nNext:");
      res.notes.forEach((n, i) => say(`  ${i + 1}. ${n}`));
      return;
    }
    case "check": {
      const { config, secret, tasks } = readConfig(process.cwd());
      const url = str(flags, "url") ?? config.url;
      say(`Checking ${url} ...`);
      const lines = await checkApp({ url, secret }, tasks);
      for (const l of lines) say(`  ${l.ok ? "✓" : "✗"} ${l.label}${!l.ok && l.detail ? `\n      ${l.detail}` : ""}`);
      const bad = lines.filter((l) => !l.ok).length;
      say(bad ? `\n${bad} problem(s) to fix.` : "\nAll good: this app is ready to plug into Furrow.");
      if (bad) process.exitCode = 1;
      return;
    }
    case "push": {
      const appId = str(flags, "app");
      const key = keyOf(flags);
      if (!appId || !key) throw new Error("Use: furrow push --app <appId> --key fk_live_...");
      const { tasks } = readConfig(process.cwd());
      const res = await pushTasks(apiOf(flags), key, appId, tasks);
      say(`Uploaded ${res.saved} task(s) to ${appId}.`);
      return;
    }
    default:
      say(readHelp());
  }
}

// What `--json` prints at the end (one line), for scripts like the Python add-on.
export const resultJson = (run: RunFile) => ({
  run: { id: run.id, status: run.status, agentName: run.agentName, mode: run.mode, tasks: run.tasks, tries: run.tries, note: run.note ?? null, uploadedAt: run.uploadedAt },
  summary: summarize(run),
});

const readHelp = () =>
  [
    `furrow ${runnerPkg.version}: run your AI agent on apps plugged into Furrow, on your computer.`,
    "",
    "For agent builders:",
    '  furrow run --agent "<command>" --tasks app_xxxx[/<task id>],... --key fk_live_...',
    "                             run your agent on plugged-in apps (pick them in the store on the website)",
    "      --tries N              tries per task (default 1)",
    "      --mode tools|browser   tools: the app's actions as MCP tools (default); browser: the app's real screens",
    "      --concurrency N        tries at the same time",
    "      --name my-agent        the agent's name on your dashboard",
    "      --json                 print the result as one line of JSON at the end",
    "  furrow resume <runId>      finish a run that was stopped",
    "  furrow retry <runId>       run the tries that didn't pass again",
    "  furrow cancel <runId>      stop a run (from another terminal)",
    "  furrow runs                list the runs on this computer",
    "  furrow show <runId>        a run's summary",
    "  furrow upload <runId>      upload a run's summary to your dashboard (runs with --key upload by themselves)",
    "  furrow replay [runId]      open the replay viewer (recordings never leave this computer) [--port 3060]",
    "  furrow export <runId> --format json|openai|tinker [--out folder]",
    "                             turn a run's recordings into training files",
    "",
    "For startups (in your app's folder):",
    "  furrow init [--url http://localhost:3000]",
    "                             add Furrow to this app (Next.js or Express)",
    "  furrow check [--url ...]   check the app is ready to plug in (it must be running)",
    "  furrow push --app <appId> --key fk_live_...",
    "                             upload furrow.tasks.json to your app on the Furrow website",
    "",
    "Furrow's own proof runs only (FURROW_INTERNAL=1, from the GitHub repo, not the npm package):",
    "  furrow tasks               list Furrow's test tasks",
    "  furrow run --benchmark     run Furrow Bench (tools mode, no --tasks)",
    "  furrow run --mode pc       the Windows program, in Windows Sandbox",
    "",
    "Everywhere:",
    "  --key fk_live_...          your team's API key (or FURROW_API_KEY)",
    "  --api https://...          the Furrow website to talk to (or FURROW_API; default https://app.furrow.run)",
    "  furrow --version, -v       print the version",
    "  furrow help                this help",
    "",
    "Your agent gets its MCP link as {link} in the command (or as the last argument), and as FURROW_MCP_URL.",
    "Docs: https://app.furrow.run/docs",
  ].join("\n");
