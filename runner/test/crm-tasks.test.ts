// Every CRM task: "perfect" passes with score 1, "lazy" fails, "careless" (does the job, then renames a
// contact nobody asked about) fails the damage check. And the CRM's world contract, like Ledgerly's.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TASKS } from "../../tasks/index.ts";
import { CRM } from "../../worlds/crm/src/world/index.ts";
import { makeData, runAction } from "../../sdk/src/world.ts";
import { worldClient } from "../../sdk/src/client.ts";
import { playLocal } from "../src/grade.ts";
import { serveWorld } from "../src/local-worlds.ts";
import type { ScriptedAgent } from "../../tasks/kit.ts";

const crmTasks = TASKS.filter((t) => t.world === "crm");
const lazy: ScriptedAgent<any> = async () => {};
const careless =
  (perfect: ScriptedAgent<any>): ScriptedAgent<any> =>
  async (ctx) => {
    const answer = await perfect(ctx);
    const victim = ctx.start.contacts.filter((c: { mergedInto: string | null }) => !c.mergedInto)[20];
    await ctx.act("update_contact", { contact_id: victim.id, name: `${victim.name} (old)` });
    return answer ?? undefined;
  };

test("about 30 CRM tasks with unique ids, some questions", () => {
  assert.ok(crmTasks.length >= 30, `${crmTasks.length}`);
  assert.equal(new Set(crmTasks.map((t) => t.id)).size, crmTasks.length);
  assert.ok(crmTasks.filter((t) => t.kind === "answer").length >= 5);
});

for (const task of crmTasks) {
  test(`${task.id}: perfect passes, lazy fails, careless is caught`, async () => {
    const p = await playLocal(task, CRM, task.perfect);
    assert.equal(p.grade.passed, true, `perfect failed: ${JSON.stringify(p.grade.checks.filter((c) => !c.passed))}`);
    assert.equal(p.grade.score, 1);
    assert.equal((await playLocal(task, CRM, lazy)).grade.passed, false, "lazy passed");
    const c = await playLocal(task, CRM, careless(task.perfect));
    assert.equal(c.grade.checks.find((x) => x.name === "nothing else was damaged")?.passed, false, "damage not caught");
  });
}

test("CRM world contract: same seed same data, reset, isolation, refused actions change nothing", async () => {
  for (const s of ["small", "medium", "messy"]) {
    assert.deepEqual(CRM.seeds[s].make(1), CRM.seeds[s].make(1));
    assert.notDeepEqual(CRM.seeds[s].make(1), CRM.seeds[s].make(2));
  }
  const w = await serveWorld(CRM, "s");
  try {
    const c = worldClient({ url: w.url, secret: "s" });
    const a = (await c.makeCopy("small")).copyId;
    const b = (await c.makeCopy("small")).copyId;
    const start = (await c.state(a)).data;
    await c.act(a, "create_contact", { name: "Only In A" });
    assert.equal(((await c.act(b, "list_contacts", { query: "Only In A" })) as { result: unknown[] }).result.length, 0);
    const refused = await c.act(a, "move_deal", { deal_id: "dl_999", stage: "won", reason: "x" });
    assert.ok("error" in refused);
    await c.reset(a);
    assert.deepEqual((await c.state(a)).data, start);
    const t = Date.now();
    const ids = [];
    for (let i = 0; i < 100; i++) ids.push((await c.makeCopy("medium")).copyId);
    for (const id of ids) await c.deleteCopy(id);
    assert.ok(Date.now() - t < 10_000);
  } finally {
    await w.close();
  }
  // Setup steps work on the CRM too.
  const made = makeData(CRM, "small", 1, [{ action: "create_deal", input: { name: "x", company_id: "co_001" } }]);
  assert.ok(made.ok);
  assert.ok(!runAction(CRM, CRM.seeds.small.make(1), "nope", {}).ok);
});
