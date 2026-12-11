// Helpdesk + Inbox screens: a task in each done only by clicking and typing in the real app, with the same
// grade as the tools version.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { TASKS } from "../../tasks/index.ts";
import { HELPDESK } from "../../worlds/helpdesk/src/world/index.ts";
import { INBOX } from "../../worlds/inbox/src/world/index.ts";
import { Engine } from "../src/engine.ts";
import { runAttempt } from "../src/attempt.ts";
import { browserToolset, closeBrowser } from "../src/browser.ts";
import { startWorldApp, type WorldApp } from "../src/world-apps.ts";
import { playLocal } from "../src/grade.ts";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const AGENT = `"${process.execPath}" --import "${new URL("../register.mjs", import.meta.url).href}" --no-warnings "${here("fake-browser-agent.ts")}"`;

let apps: WorldApp[] = [];
let engine: Engine;

before(async () => {
  apps = await Promise.all([startWorldApp("helpdesk", (s) => console.log(s)), startWorldApp("inbox", (s) => console.log(s))]);
  engine = new Engine({
    worlds: { helpdesk: { url: apps[0].url, secret: apps[0].secret }, inbox: { url: apps[1].url, secret: apps[1].secret } },
    browserToolset: browserToolset({}),
  });
  await engine.listen();
});

after(async () => {
  await engine?.close();
  await closeBrowser();
  await Promise.all(apps.map((a) => a.stop()));
});

for (const [id, def] of [
  ["helpdesk/refund-macro", HELPDESK],
  ["inbox/reply-reschedule", INBOX],
] as const) {
  test(`${id} passes in browser mode with the same grade as tools mode`, { timeout: 180_000 }, async () => {
    const task = TASKS.find((t) => t.id === id)!;
    const rec = await runAttempt(engine, task, { agent: AGENT, mode: "browser" });
    assert.equal(rec.state, "passed", `${rec.reason}\n${JSON.stringify(rec.grade?.checks)}\n${rec.agentLog.slice(-2000)}`);
    assert.ok(rec.steps.every((s) => ["look", "click", "type", "choose", "go_to", "press", "scroll"].includes(s.tool)));
    const tools = await playLocal(task, def as any, task.perfect);
    assert.deepEqual(rec.grade!.checks.map((c) => [c.name, c.passed]), tools.grade.checks.map((c) => [c.name, c.passed]));
  });
}
