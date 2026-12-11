// Phase 14: tasks across apps. Every task: perfect passes, lazy fails, careless (an unrelated change in one of
// the apps) is caught. Linked copies: made for the same company, reset and deleted together, and emails one app
// sends land in the inbox copy. And one runs end to end through the engine with the fake agent over MCP.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { TASKS } from "../../tasks/index.ts";
import { WORLD_DEFS } from "../../tasks/worlds.ts";
import { playLinked } from "../src/grade.ts";
import { serveWorld } from "../src/local-worlds.ts";
import { LinkedCopies } from "../src/linked.ts";
import { Engine } from "../src/engine.ts";
import { runAttempt } from "../src/attempt.ts";
import { startLocalWorlds } from "../src/local-worlds.ts";
import type { ScriptedAgent } from "../../tasks/kit.ts";

const suite = TASKS.filter((t) => t.world === "suite");
const lazy: ScriptedAgent<any> = async () => {};
const careless =
  (task: (typeof suite)[number]): ScriptedAgent<any> =>
  async (ctx) => {
    const answer = await task.perfect(ctx);
    // Rename someone nobody asked about, in the first app the task uses.
    const w = task.worlds![0];
    if (w === "ledgerly") await ctx.act("ledgerly_update_customer", { customer_id: "cus_020", name: "Renamed by mistake" });
    if (w === "crm") await ctx.act("crm_update_contact", { contact_id: "ct_020", name: "Renamed by mistake" });
    if (w === "helpdesk") await ctx.act("helpdesk_tag_ticket", { ticket_id: "tk_019", add: ["careless"] });
    if (w === "inbox") await ctx.act("inbox_move_message", { message_id: "msg_010", folder: "trash" });
    return answer ?? undefined;
  };

test("about 15 tasks across apps", () => {
  assert.ok(suite.length >= 12, `${suite.length}`);
  for (const t of suite) assert.ok(t.worlds && t.worlds.length >= 2, t.id);
});

for (const task of suite) {
  test(`${task.id}: perfect passes, lazy fails, careless is caught; copies cleaned up`, async () => {
    const p = await playLinked(task, task.perfect);
    assert.equal(p.grade.passed, true, `perfect failed: ${JSON.stringify(p.grade.checks.filter((c) => !c.passed))}`);
    assert.equal(p.copiesLeft, 0);
    assert.equal((await playLinked(task, lazy)).grade.passed, false, "lazy passed");
    const c = await playLinked(task, careless(task));
    assert.equal(c.grade.checks.find((x) => x.name === "nothing else was damaged")?.passed, false, "damage not caught");
  });
}

test("linked copies: same company everywhere, reset and delete together, emails land in the inbox", async () => {
  const names = ["ledgerly", "crm", "helpdesk", "inbox"];
  const served = await Promise.all(names.map(async (w) => [w, await serveWorld(WORLD_DEFS[w], "s")] as const));
  try {
    const worlds = Object.fromEntries(served.map(([w, s]) => [w, { url: s.url, secret: "s" }]));
    const set = await LinkedCopies.make(worlds, names, "linked", 1);
    const { start } = await set.state();
    const s = start as any;
    // The same customers in every app.
    assert.equal(s.ledgerly.customers[3].email, s.helpdesk.customers[3].email);
    assert.equal(s.ledgerly.customers[3].email, s.crm.contacts[3].email);
    // A reminder in Ledgerly shows up in the inbox's Sent folder.
    const overdue = (s.ledgerly.invoices as any[]).find((i) => i.dueAt < "2026-06-01" && !s.ledgerly.payments.some((p: any) => p.invoiceId === i.id));
    assert.ok("result" in (await set.act("ledgerly_send_reminder", { invoice_id: overdue.id }))!);
    assert.ok("result" in (await set.act("helpdesk_reply_ticket", { ticket_id: "tk_001", body: "On it." }))!);
    const now = (await set.state()).data as any;
    const sentNow = now.inbox.messages.filter((m: any) => m.folder === "sent");
    assert.equal(sentNow.length, 2);
    assert.ok(sentNow.some((m: any) => /Payment reminder/.test(m.subject)));
    // Reset brings every app back; delete removes every copy.
    await set.reset();
    assert.deepEqual((await set.state()).data, start);
    await set.delete();
    assert.equal(served.reduce((n, [, w]) => n + w.rows.size, 0), 0);
  } finally {
    await Promise.all(served.map(([, w]) => w.close()));
  }
});

test("a task across apps runs end to end through the engine with the fake agent", { timeout: 60_000 }, async () => {
  const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
  const FAKE = `"${process.execPath}" --import "${new URL("../register.mjs", import.meta.url).href}" --no-warnings "${here("fake-agent.ts")}"`;
  const task = suite.find((t) => t.id === "suite/remind-and-sent")!;
  const worlds = await startLocalWorlds(task.worlds!);
  const engine = new Engine({ worlds: worlds.worlds });
  await engine.listen();
  try {
    const rec = await runAttempt(engine, task, { agent: FAKE });
    assert.equal(rec.state, "passed", `${rec.reason}\n${rec.agentLog}`);
    assert.ok(rec.steps.every((s) => s.tool.startsWith("ledgerly_")));
    assert.ok(rec.tools!.some((t) => t.name === "inbox_reply") && !rec.tools!.some((t) => t.name.includes("_deliver")));
    assert.equal(worlds.copies(), 0);
  } finally {
    await engine.close();
    await worlds.close();
  }
});
