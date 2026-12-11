// Phase 13: a CRM task done only by clicking and typing in the CRM's real screens, with the same grade as
// the tools version.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { TASKS } from "../../tasks/index.ts";
import { CRM } from "../../worlds/crm/src/world/index.ts";
import { Engine } from "../src/engine.ts";
import { runAttempt } from "../src/attempt.ts";
import { browserToolset, closeBrowser } from "../src/browser.ts";
import { startWorldApp, type WorldApp } from "../src/world-apps.ts";
import { playLocal } from "../src/grade.ts";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const AGENT = `"${process.execPath}" --import "${new URL("../register.mjs", import.meta.url).href}" --no-warnings "${here("fake-browser-agent.ts")}"`;

let app: WorldApp;
let engine: Engine;

before(async () => {
  app = await startWorldApp("crm", (s) => console.log(s));
  // A cold test app can take a while to make its first copy on a slow CI machine.
  engine = new Engine({ worlds: { crm: { url: app.url, secret: app.secret, copyTimeoutMs: 120_000 } }, browserToolset: browserToolset({}) });
  await engine.listen();
});

after(async () => {
  await engine?.close();
  await closeBrowser();
  await app?.stop();
});

test("crm/mark-lost passes in browser mode with the same grade as tools mode", { timeout: 180_000 }, async () => {
  const task = TASKS.find((t) => t.id === "crm/mark-lost")!;
  const rec = await runAttempt(engine, task, { agent: AGENT, mode: "browser" });
  assert.equal(rec.state, "passed", `${rec.reason}\n${JSON.stringify(rec.grade?.checks)}\n${rec.agentLog.slice(-2000)}`);
  assert.ok(rec.steps.every((s) => ["look", "click", "type", "choose", "go_to", "press", "scroll"].includes(s.tool)));
  const tools = await playLocal(task, CRM, task.perfect);
  assert.deepEqual(rec.grade!.checks.map((c) => [c.name, c.passed]), tools.grade.checks.map((c) => [c.name, c.passed]));
});
