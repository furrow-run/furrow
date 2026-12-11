// Phase 10: recordings + replay. Every step is saved in order with what it changed; replaying the recorded
// changes from the start data gives exactly the copy's real final data; the local viewer shows every step and
// steps with the arrow keys; the download matches; training exports have the right lines.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { Engine } from "../src/engine.ts";
import { startLocalWorlds } from "../src/local-worlds.ts";
import { browserToolset, closeBrowser } from "../src/browser.ts";
import { startWorldApp, type WorldApp } from "../src/world-apps.ts";
import { createRun, playRun, runDir, type RunFile } from "../src/run.ts";
import { loadAttempts } from "../src/results.ts";
import { attemptJson, exportRun, replayRecords, replayServer } from "../src/replay.ts";
import { taskById } from "../../tasks/index.ts";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const node = (file: string) => `"${process.execPath}" --import "${new URL("../register.mjs", import.meta.url).href}" --no-warnings "${here(file)}"`;

let toolsRun: RunFile;
let browserRun: RunFile;
let viewer: Awaited<ReturnType<typeof replayServer>>;

before(async () => {
  process.env.FURROW_HOME = mkdtempSync(join(tmpdir(), "furrow-home-"));
  // A tools-mode run: tasks that add, change and merge records, and a question.
  const worlds = await startLocalWorlds(["ledgerly"]);
  const engine = new Engine({ worlds: worlds.worlds });
  await engine.listen();
  toolsRun = await playRun(createRun({ tasks: ["ledgerly/merge-and-remind", "ledgerly/new-customer-invoice", "ledgerly/answer-top-owed"], tries: 1, agent: node("fake-agent.ts"), agentName: "fake", concurrency: 3 }), engine);
  await engine.close();
  await worlds.close();
  // A browser-mode run, for screenshots.
  const app: WorldApp = await startWorldApp("ledgerly");
  browserRun = createRun({ tasks: ["ledgerly/note-on-invoice"], tries: 1, agent: node("fake-browser-agent.ts"), mode: "browser", concurrency: 1 });
  const bEngine = new Engine({ worlds: { ledgerly: { url: app.url, secret: app.secret } }, browserToolset: browserToolset({ screensDir: join(runDir(browserRun.id), "screens") }) });
  await bEngine.listen();
  browserRun = await playRun(browserRun, bEngine);
  await bEngine.close();
  await closeBrowser();
  await app.stop();
  viewer = await replayServer(0);
});

after(() => viewer?.server.close());

test("every step is saved in order, and replaying its changes gives the real final data", () => {
  for (const run of [toolsRun, browserRun]) {
    const recs = loadAttempts(runDir(run.id));
    assert.equal(recs.length, run.slots.length);
    for (const r of recs) {
      assert.equal(r.state, "passed", `${r.taskId}: ${r.reason}`);
      assert.deepEqual(r.steps.map((s) => s.n), r.steps.map((_, i) => i + 1));
      assert.ok(r.steps.every((s, i) => i === 0 || s.at >= r.steps[i - 1].at));
      const task = taskById(r.taskId)!;
      const rebuilt = replayRecords(task.records(r.startData), r.steps);
      assert.deepEqual(rebuilt, task.records(r.endData), `${r.taskId}: the recording doesn't add up to the final data`);
    }
  }
  const merge = loadAttempts(runDir(toolsRun.id)).find((r) => r.taskId === "ledgerly/merge-and-remind")!;
  const mergeStep = merge.steps.find((s) => s.tool === "merge_customers")!;
  assert.ok(mergeStep.changes!.some((c) => c.collection === "customers" && c.fields.includes("mergedInto")));
  const question = loadAttempts(runDir(toolsRun.id)).find((r) => r.taskId === "ledgerly/answer-top-owed")!;
  assert.ok(question.answer);
});

test("the replay page shows every step in order and steps with the arrow keys", { timeout: 120_000 }, async () => {
  const rec = loadAttempts(runDir(toolsRun.id)).find((r) => r.taskId === "ledgerly/merge-and-remind")!;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`${viewer.url}/run/${toolsRun.id}`);
    await page.getByText("ledgerly/merge-and-remind").click();
    const items = page.locator("#steps li");
    assert.equal(await items.count(), rec.steps.length);
    const tools = await items.locator("b").allTextContents();
    assert.deepEqual(tools, rec.steps.map((s) => s.tool));
    await page.getByRole("heading", { name: `Step 1: ${rec.steps[0].tool}` }).waitFor();
    await page.keyboard.press("ArrowRight");
    await page.getByRole("heading", { name: `Step 2: ${rec.steps[1].tool}` }).waitFor();
    await page.keyboard.press("ArrowLeft");
    await page.getByRole("heading", { name: `Step 1: ${rec.steps[0].tool}` }).waitFor();
    await page.getByText("What changed in the data").waitFor();
    await page.getByText("✓ nothing else was damaged").waitFor();

    // Browser mode: the screenshot after each step is shown.
    const b = loadAttempts(runDir(browserRun.id))[0];
    await page.goto(`${viewer.url}/attempt/${browserRun.id}/${b.id}`);
    const img = page.locator("img.shot");
    await img.waitFor();
    const src = await img.getAttribute("src");
    const shot = await fetch(`${viewer.url}${src}`);
    assert.equal(shot.status, 200);
    assert.equal(shot.headers.get("content-type"), "image/png");
  } finally {
    await browser.close();
  }
});

test("the download opens and matches the recording", async () => {
  const rec = loadAttempts(runDir(toolsRun.id))[0];
  const got = await fetch(`${viewer.url}/download/${toolsRun.id}/${rec.id}`).then((r) => r.json());
  assert.deepEqual(got, JSON.parse(JSON.stringify(attemptJson(toolsRun, rec))));
  const onDisk = JSON.parse(readFileSync(join(runDir(toolsRun.id), "attempts", `${rec.id}.json`), "utf8"));
  assert.equal(got.steps.length, onDisk.steps.length);
  assert.deepEqual(got.grade, onDisk.grade);
  assert.equal(got.task.instructions, onDisk.instructions);
});

test("training exports: OpenAI (fine-tuning + reinforcement) and Tinker", () => {
  const [sft, rft] = exportRun(toolsRun, "openai");
  const sftLines = sft.body.trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(sftLines.length, 3, "every passed attempt");
  const first = sftLines[0];
  assert.equal(first.messages[0].role, "system");
  assert.equal(first.messages[1].role, "user");
  assert.ok(first.messages.some((m: { tool_calls?: unknown[] }) => m.tool_calls?.length));
  assert.ok(first.messages.some((m: { role: string }) => m.role === "tool"));
  assert.ok(first.tools.length > 5 && first.tools[0].type === "function");
  const rftLines = rft.body.trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(rftLines.length, 3, "one prompt per task");
  assert.ok(rftLines.every((l: { task_id: string; messages: unknown[] }) => l.task_id && l.messages.length === 1));
  const tinker = exportRun(toolsRun, "tinker")[0].body.trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(tinker.length, 3);
  assert.ok(tinker.every((l: { reward: number }) => l.reward === 1));
  const json = JSON.parse(exportRun(toolsRun, "json")[0].body);
  assert.equal(json.attempts.length, 3);
});
