// Phase 4: agents connect over MCP. A fake agent (a separate process using the official MCP client) gets the
// task, does it, submits, and the attempt is graded and stored. Wrong tokens are refused; step and time
// limits end attempts.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { TASKS, type Task } from "../../tasks/index.ts";
import { LEDGERLY } from "../../worlds/ledgerly/src/world/index.ts";
import { Engine } from "../src/engine.ts";
import { runAttempt } from "../src/attempt.ts";
import { loadAttempts } from "../src/results.ts";
import { serveWorld } from "../src/local-worlds.ts";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const FAKE = `"${process.execPath}" --import "${new URL("../register.mjs", import.meta.url).href}" --experimental-strip-types --no-warnings "${here("fake-agent.ts")}"`;
const task = (id: string) => TASKS.find((t) => t.id === `ledgerly/${id}`)!;

let world: Awaited<ReturnType<typeof serveWorld>>;
let engine: Engine;
const resultsDir = mkdtempSync(join(tmpdir(), "furrow-results-"));

before(async () => {
  world = await serveWorld(LEDGERLY);
  engine = new Engine({ worlds: { ledgerly: { url: world.url, secret: world.secret } } });
  await engine.listen();
});

after(async () => {
  await engine.close();
  await world.close();
});

test("a fake agent connects over MCP, does the task, submits, and the result is graded and stored", { timeout: 60_000 }, async () => {
  const rec = await runAttempt(engine, task("record-payments-batch"), { agent: FAKE, resultsDir });
  assert.equal(rec.state, "passed", `${rec.reason}\n${rec.agentLog}`);
  assert.equal(rec.reason, "submitted");
  assert.equal(rec.grade?.score, 1);
  assert.ok(rec.steps.length >= 3, "the payments were recorded as steps");
  assert.ok(rec.steps.every((s) => s.tool === "record_payment" && s.ok));
  const saved = loadAttempts(resultsDir).find((r) => r.id === rec.id);
  assert.equal(saved?.state, "passed");
  assert.equal(world.rows.size, 0, "the copy was deleted");
});

test("a question task: the answer goes in with submit and is graded", { timeout: 60_000 }, async () => {
  const ok = await runAttempt(engine, task("answer-top-owed"), { agent: FAKE });
  assert.equal(ok.state, "passed", ok.agentLog);
  assert.ok(ok.answer && ok.answer.length > 2);
  const wrong = await runAttempt(engine, task("answer-top-owed"), { agent: FAKE, env: { FAKE_AGENT_MODE: "wrong" } });
  assert.equal(wrong.state, "failed");
  assert.equal(wrong.answer, "nobody");
});

test("a lazy agent submits without doing anything and fails", { timeout: 60_000 }, async () => {
  const rec = await runAttempt(engine, task("remind-30-overdue"), { agent: FAKE, env: { FAKE_AGENT_MODE: "lazy" } });
  assert.equal(rec.state, "failed");
  assert.equal(rec.steps.length, 0);
});

test("an agent that quits without submitting is still graded", { timeout: 60_000 }, async () => {
  const rec = await runAttempt(engine, task("update-email"), { agent: FAKE, env: { FAKE_AGENT_MODE: "quit" } });
  assert.equal(rec.reason, "agent quit");
  assert.equal(rec.state, "failed");
  assert.ok(rec.grade);
});

test("an agent command that doesn't exist ends the attempt", { timeout: 60_000 }, async () => {
  const rec = await runAttempt(engine, task("update-email"), { agent: "this-command-does-not-exist-furrow" });
  assert.ok(["failed", "errored"].includes(rec.state));
  assert.equal(world.rows.size, 0);
});

test("a wrong token is refused", { timeout: 30_000 }, async () => {
  const { id, link, done } = await engine.start(task("update-email"));
  const bad = link.replace(/token=[^&]+/, "token=wrong");
  const res = await fetch(bad, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) });
  assert.equal(res.status, 401);
  const none = await fetch(link.split("?")[0], { method: "POST", body: "{}" });
  assert.equal(none.status, 401);
  const other = await fetch(link.replace(id, "att_nope"), { method: "POST", body: "{}" });
  assert.equal(other.status, 404);
  // The right token works, with the official client.
  const client = new Client({ name: "t", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(new URL(link)));
  const { tools } = await client.listTools();
  assert.ok(tools.some((t) => t.name === "record_payment"));
  assert.ok(tools.some((t) => t.name === "get_task"));
  await client.close();
  engine.end(id, "test over");
  await done;
});

test("the step limit ends the attempt", { timeout: 60_000 }, async () => {
  const small: Task = { ...task("update-email"), maxSteps: 5 };
  const rec = await runAttempt(engine, small, { agent: FAKE, env: { FAKE_AGENT_MODE: "chatty" } });
  assert.equal(rec.state, "timed_out");
  assert.equal(rec.reason, "step limit");
  assert.equal(rec.steps.length, 5);
  assert.ok(rec.grade, "still graded");
});

test("the time limit ends the attempt", { timeout: 60_000 }, async () => {
  const quick: Task = { ...task("update-email"), timeLimitSec: 2 };
  const t = Date.now();
  const rec = await runAttempt(engine, quick, { agent: FAKE, env: { FAKE_AGENT_MODE: "slow" } });
  assert.equal(rec.state, "timed_out");
  assert.equal(rec.reason, "time limit");
  assert.ok(Date.now() - t < 15_000);
  assert.equal(world.rows.size, 0);
});
