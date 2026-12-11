// Phase 9: browser mode. A scripted agent passes 5 Ledgerly tasks only by clicking and typing in the real
// screens (the runner starts Ledgerly's app and a headless browser), and gets the same grade as the tools
// version of the same task. Screenshots are saved for every step.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { TASKS } from "../../tasks/index.ts";
import { LEDGERLY } from "../../worlds/ledgerly/src/world/index.ts";
import { Engine } from "../src/engine.ts";
import { runAttempt } from "../src/attempt.ts";
import { browserToolset, closeBrowser } from "../src/browser.ts";
import { startWorldApp, type WorldApp } from "../src/world-apps.ts";
import { playLocal } from "../src/grade.ts";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const AGENT = `"${process.execPath}" --import "${new URL("../register.mjs", import.meta.url).href}" --no-warnings "${here("fake-browser-agent.ts")}"`;
const FIVE = ["update-email", "record-bank-payment", "send-draft", "note-on-invoice", "void-double-invoice"].map((id) => `ledgerly/${id}`);

let app: WorldApp;
let engine: Engine;
const screens = mkdtempSync(join(tmpdir(), "furrow-screens-"));

before(async () => {
  app = await startWorldApp("ledgerly", (s) => console.log(s));
  // A cold test app can take a while to make its first copy on a slow CI machine.
  engine = new Engine({ worlds: { ledgerly: { url: app.url, secret: app.secret, copyTimeoutMs: 120_000 } }, browserToolset: browserToolset({ screensDir: screens }) });
  await engine.listen();
});

after(async () => {
  await engine?.close();
  await closeBrowser();
  await app?.stop();
});

for (const id of FIVE) {
  test(`${id}: passes in browser mode with the same grade as tools mode`, { timeout: 180_000 }, async () => {
    const task = TASKS.find((t) => t.id === id)!;
    const rec = await runAttempt(engine, task, { agent: AGENT, mode: "browser" });
    assert.equal(rec.state, "passed", `${rec.reason}\n${JSON.stringify(rec.grade?.checks)}\n${rec.agentLog.slice(-2000)}`);
    // Only browser tools were used.
    assert.ok(rec.steps.length > 0);
    assert.ok(rec.steps.every((s) => ["look", "click", "type", "choose", "press", "scroll", "go_to"].includes(s.tool)), rec.steps.map((s) => s.tool).join(","));
    // The same grade as the tools version.
    const tools = await playLocal(task, LEDGERLY, task.perfect);
    assert.equal(rec.grade!.score, tools.grade.score);
    assert.deepEqual(rec.grade!.checks.map((c) => [c.name, c.passed]), tools.grade.checks.map((c) => [c.name, c.passed]));
    // A screenshot for every step.
    const dir = join(screens, rec.id);
    assert.ok(existsSync(dir));
    assert.equal(readdirSync(dir).length, rec.steps.length);
    assert.ok((rec.steps.at(-1)!.output as { screenshot: string }).screenshot.endsWith(".png"));
  });
}

test("browser mode doesn't offer the app's actions as tools", { timeout: 60_000 }, async () => {
  const task = TASKS.find((t) => t.id === "ledgerly/update-email")!;
  const { id, link, done } = await engine.start(task, "browser");
  const res = await fetch(link, { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) });
  const names = ((await res.json()) as { result: { tools: { name: string }[] } }).result.tools.map((t) => t.name);
  assert.ok(names.includes("click") && names.includes("look"));
  assert.ok(!names.includes("update_customer"));
  engine.end(id, "test over");
  await done;
});
