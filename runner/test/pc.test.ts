// Phase 15: PC apps. Ledgerly Desktop (an Electron program) runs inside Windows Sandbox; a scripted computer-use
// agent passes tasks with only screenshots, clicks and typing, with the same grade as the tools version; the
// grader reads the program's own data file; reset brings back a clean sandbox with the starting data; replays
// have the desktop screenshots and add up to the final data. Start and reset times are printed.
// Needs Windows Sandbox (Windows 10/11 Pro). Skipped on computers without it.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { TASKS } from "../../tasks/index.ts";
import { LEDGERLY } from "../../worlds/ledgerly/src/world/index.ts";
import { DESKTOP } from "../../worlds/desktop/src/world.ts";
import { worldClient } from "../../sdk/src/client.ts";
import { Engine } from "../src/engine.ts";
import { createRun, playRun, runDir, type RunFile } from "../src/run.ts";
import { loadAttempts } from "../src/results.ts";
import { replayRecords } from "../src/replay.ts";
import { playLocal } from "../src/grade.ts";
import { TIMINGS, pcToolset, sandboxCheck, sandboxFor, servePcWorld } from "../src/pc.ts";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const AGENT = `"${process.execPath}" --import "${new URL("../register.mjs", import.meta.url).href}" --no-warnings "${here("fake-pc-agent.ts")}"`;
const skip = sandboxCheck().ok ? false : "Windows Sandbox isn't on here";
const IDS = ["desktop/update-email", "desktop/record-bank-payment", "desktop/send-draft", "desktop/void-double-invoice", "desktop/answer-top-owed"];

let world: Awaited<ReturnType<typeof servePcWorld>>;
let run: RunFile;

before(async () => {
  if (skip) return;
  process.env.FURROW_HOME = mkdtempSync(join(tmpdir(), "furrow-home-"));
  world = await servePcWorld(DESKTOP, { log: (s) => console.log(s) });
  run = createRun({ tasks: IDS, tries: 1, agent: AGENT, agentName: "fake-pc", mode: "pc", concurrency: 1 });
  const engine = new Engine({ worlds: { desktop: { url: world.url, secret: world.secret, copyTimeoutMs: world.copyTimeoutMs } }, pcToolset: pcToolset({ screensDir: join(runDir(run.id), "screens") }) });
  await engine.listen();
  run = await playRun(run, engine);
  await engine.close();
});

after(async () => {
  await world?.close();
  if (TIMINGS.length) console.log("PC timings (ms):", JSON.stringify(TIMINGS.map((t) => [t.kind, t.ms])));
});

test("a scripted computer-use agent passes PC tasks with the same grade as tools mode", { skip, timeout: 900_000 }, async () => {
  const recs = loadAttempts(runDir(run.id));
  assert.equal(recs.length, IDS.length);
  for (const r of recs) {
    assert.equal(r.state, "passed", `${r.taskId}: ${r.reason} ${JSON.stringify(r.grade?.checks)}`);
    assert.equal(r.mode, "pc");
    assert.ok(r.steps.every((s) => ["screenshot", "click", "double_click", "type", "key", "scroll"].includes(s.tool)), r.taskId);
    const task = TASKS.find((t) => t.id === r.taskId)!;
    const tools = await playLocal({ ...task, world: "ledgerly" }, LEDGERLY, task.perfect);
    assert.deepEqual(r.grade!.checks.map((c) => [c.name, c.passed]), tools.grade.checks.map((c) => [c.name, c.passed]), r.taskId);
  }
});

test("replays have a desktop screenshot for every step and add up to the final data", { skip }, () => {
  for (const r of loadAttempts(runDir(run.id))) {
    const task = TASKS.find((t) => t.id === r.taskId)!;
    for (const s of r.steps) assert.ok(existsSync((s.output as { screenshot: string }).screenshot), `${r.taskId} step ${s.n} has no screenshot`);
    assert.deepEqual(replayRecords(task.records(r.startData), r.steps), task.records(r.endData), r.taskId);
  }
});

test("the grader reads the program's data file, and reset brings back a clean sandbox", { skip, timeout: 600_000 }, async () => {
  const client = worldClient({ url: world.url, secret: world.secret, copyTimeoutMs: world.copyTimeoutMs });
  const { copyId } = await client.makeCopy("medium", 1, []);
  const sb = sandboxFor(copyId)!;
  const seed = DESKTOP.seeds.medium.make(1);
  // Change something on screen: a customer's email.
  const who = seed.customers.find((c) => !c.mergedInto)!;
  const shot = async () => (await sb.ask("shot")).controls as { name: string; x: number; y: number }[];
  const at = async (name: string) => (await shot()).find((c) => c.name === name)!;
  await sb.ask("click", await at("Customers"));
  await sb.ask("click", await at(who.name));
  await sb.ask("click", await at("Email"));
  await sb.ask("key", { key: "ctrl+a" });
  await sb.ask("type", { text: "changed@example.com" });
  await sb.ask("click", await at("Save details"));
  await new Promise((r) => setTimeout(r, 500));
  const changed = (await client.state(copyId)).data as typeof seed;
  assert.equal(changed.customers.find((c) => c.id === who.id)!.email, "changed@example.com");
  const oldSandbox = sb.id;
  await client.reset(copyId);
  assert.notEqual(sandboxFor(copyId)!.id, oldSandbox, "reset opens a new sandbox");
  assert.deepEqual((await client.state(copyId)).data, seed);
  await client.deleteCopy(copyId);
  assert.equal(sandboxFor(copyId), undefined);
});
