// Phase 5: runs at scale on this computer. A 50-attempt run with the fake agent finishes and cleans up every
// copy; the summary matches the attempts; a runner killed mid-run finishes the run when started again.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Engine } from "../src/engine.ts";
import { startLocalWorlds } from "../src/local-worlds.ts";
import { createRun, loadRun, playRun, retryFailed, runDir, summarize, type RunFile } from "../src/run.ts";
import { uploadBody } from "../src/upload.ts";
import { pickTasks } from "../src/cli.ts";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const FAKE = `"${process.execPath}" --import "${new URL("../register.mjs", import.meta.url).href}" --experimental-strip-types --no-warnings "${here("fake-agent.ts")}"`;
const CLI = here("../bin/furrow.mjs");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const TEN = [
  "ledgerly/record-bank-payment",
  "ledgerly/remind-customer",
  "ledgerly/answer-top-owed",
  "ledgerly/create-invoice",
  "ledgerly/fix-zero-tax",
  "ledgerly/merge-duplicates",
  "ledgerly/update-email",
  "ledgerly/answer-count-overdue",
  "ledgerly/void-double-invoice",
  "ledgerly/note-on-invoice",
];

test("a 50-attempt run finishes on this computer, cleans up every copy, and the summary matches", { timeout: 300_000 }, async () => {
  process.env.FURROW_HOME = mkdtempSync(join(tmpdir(), "furrow-home-"));
  const worlds = await startLocalWorlds(["ledgerly"]);
  const engine = new Engine({ worlds: worlds.worlds });
  await engine.listen();
  try {
    // Half the tasks with the perfect fake agent, so there are passes; the run is 10 tasks × 5 tries.
    const run = createRun({ tasks: TEN, tries: 5, agent: FAKE, agentName: "fake", concurrency: 6 });
    assert.equal(run.slots.length, 50);
    const t = Date.now();
    const done = await playRun(run, engine);
    console.log(`50 attempts in ${Math.round((Date.now() - t) / 1000)} s`);
    assert.equal(done.status, "finished");
    assert.ok(done.slots.every((s) => s.state === "done"));
    assert.equal(worlds.copies(), 0, "every copy was deleted");

    const files = readdirSync(join(runDir(run.id), "attempts"));
    assert.equal(files.length, 50, "one file per attempt");
    const recs = files.map((f) => JSON.parse(readFileSync(join(runDir(run.id), "attempts", f), "utf8")));
    const s = summarize(done);
    assert.equal(s.done, 50);
    assert.equal(s.passed, recs.filter((r) => r.state === "passed").length);
    assert.equal(s.passed, 50, `all pass with the perfect fake agent: ${JSON.stringify(s.byState)}`);
    for (const p of s.perTask) assert.equal(p.attempts, 5);
    assert.equal(s.avgScore, 1);

    const body = JSON.stringify(uploadBody(done));
    assert.ok(Buffer.byteLength(body) < 100_000, `upload is ${Buffer.byteLength(body)} bytes`);
  } finally {
    await engine.close();
    await worlds.close();
  }
});

test("failed attempts are grouped by check, and retry runs only those again", { timeout: 120_000 }, async () => {
  process.env.FURROW_HOME = mkdtempSync(join(tmpdir(), "furrow-home-"));
  const worlds = await startLocalWorlds(["ledgerly"]);
  const engine = new Engine({ worlds: worlds.worlds });
  await engine.listen();
  try {
    const run = createRun({ tasks: ["ledgerly/remind-30-overdue", "ledgerly/update-email"], tries: 2, agent: FAKE, concurrency: 4 });
    process.env.FAKE_AGENT_MODE = "lazy";
    let done: RunFile = await playRun(run, engine);
    const s = summarize(done);
    assert.equal(s.passed, 0);
    assert.ok(s.failures.some((f) => f.check === "every 30+ day overdue invoice was reminded" && f.count === 2));
    process.env.FAKE_AGENT_MODE = "perfect";
    assert.equal(retryFailed(done), 4);
    done = await playRun(loadRun(run.id), engine);
    assert.equal(summarize(done).passed, 4);
    assert.ok(done.slots.every((x) => x.retries === 1));
  } finally {
    delete process.env.FAKE_AGENT_MODE;
    await engine.close();
    await worlds.close();
  }
});

test("stopping the runner mid-run and starting it again still finishes the run", { timeout: 300_000 }, async () => {
  const home = mkdtempSync(join(tmpdir(), "furrow-home-"));
  const env = { ...process.env, FURROW_HOME: home };
  const child = spawn(process.execPath, [CLI, "run", "--agent", FAKE, "--tasks", TEN.join(","), "--tries", "2", "--concurrency", "2", "--name", "fake"], { env, stdio: "pipe" });
  let out = "";
  child.stdout.on("data", (d) => (out += d));
  child.stderr.on("data", (d) => (out += d));
  // Wait until a few attempts are done, then kill the runner hard.
  let runId = "";
  for (let i = 0; i < 600 && !runId; i++) {
    await sleep(100);
    const finished = (out.match(/\[\d+\/20\]/g) ?? []).length;
    if (finished >= 4) runId = /Run (run_[a-z0-9_]+)/.exec(out)?.[1] ?? "";
  }
  assert.ok(runId, `runner didn't start:\n${out}`);
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"]);
  else child.kill("SIGKILL");
  await sleep(500);
  process.env.FURROW_HOME = home;
  const mid = loadRun(runId);
  const doneBefore = mid.slots.filter((s) => s.state === "done").length;
  assert.ok(doneBefore >= 4 && doneBefore < 20, `${doneBefore} done before the kill`);
  assert.equal(mid.status, "running");

  const res = spawnSync(process.execPath, [CLI, "resume", runId], { env, encoding: "utf8", timeout: 240_000 });
  assert.equal(res.status, 0, res.stdout + res.stderr);
  const after = loadRun(runId);
  assert.equal(after.status, "finished", res.stdout);
  assert.ok(after.slots.every((s) => s.state === "done"));
  assert.equal(summarize(after).passed, 20);
});

test("task picking: all, a world, ids, tags", () => {
  assert.ok(pickTasks("all").length >= 30);
  assert.equal(pickTasks("ledgerly").length, pickTasks("all").filter((t) => t.startsWith("ledgerly/")).length);
  assert.deepEqual(pickTasks("ledgerly/update-email, ledgerly/create-invoice"), ["ledgerly/update-email", "ledgerly/create-invoice"]);
  assert.ok(pickTasks("tag:question").length >= 5);
});
