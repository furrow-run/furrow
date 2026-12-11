// Phase 14: the Helpdesk and Inbox worlds. Every task: "perfect" passes with score 1, "lazy" fails,
// "careless" (does the job, then changes something nobody asked about) fails the damage check. Plus each
// world's contract: same seed same data, reset, copies stay apart.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TASKS } from "../../tasks/index.ts";
import { WORLD_DEFS } from "../../tasks/worlds.ts";
import { worldClient } from "../../sdk/src/client.ts";
import { playLocal } from "../src/grade.ts";
import { serveWorld } from "../src/local-worlds.ts";
import type { ScriptedAgent } from "../../tasks/kit.ts";

const lazy: ScriptedAgent<any> = async () => {};
// Something no task asks for, per world.
const damage: Record<string, (start: any, act: any) => Promise<unknown>> = {
  helpdesk: (h, act) => {
    const victim = [...h.tickets].reverse().find((t: any) => t.status === "closed" && t.tags.length && t.id !== "tk_002" && !t.mergedInto);
    return act("tag_ticket", { ticket_id: victim.id, add: ["careless"] });
  },
  inbox: (b, act) => act("move_message", { message_id: b.messages.find((m: any) => m.subject === "Can we move our call?").id, folder: "trash" }),
};
const careless =
  (world: string, perfect: ScriptedAgent<any>): ScriptedAgent<any> =>
  async (ctx) => {
    const answer = await perfect(ctx);
    await damage[world](ctx.start, ctx.act);
    return answer ?? undefined;
  };

for (const world of ["helpdesk", "inbox"]) {
  const tasks = TASKS.filter((t) => t.world === world);
  test(`${world}: about 30 tasks, unique ids, some questions`, () => {
    assert.ok(tasks.length >= 25, `${tasks.length}`);
    assert.equal(new Set(tasks.map((t) => t.id)).size, tasks.length);
    assert.ok(tasks.filter((t) => t.kind === "answer").length >= 5);
  });
  for (const task of tasks) {
    test(`${task.id}: perfect passes, lazy fails, careless is caught`, async () => {
      const def = WORLD_DEFS[world];
      const p = await playLocal(task, def, task.perfect);
      assert.equal(p.grade.passed, true, `perfect failed: ${JSON.stringify(p.grade.checks.filter((c) => !c.passed))}`);
      assert.equal((await playLocal(task, def, lazy)).grade.passed, false, "lazy passed");
      const c = await playLocal(task, def, careless(world, task.perfect));
      assert.equal(c.grade.checks.find((x) => x.name === "nothing else was damaged")?.passed, false, "damage not caught");
    });
  }
  test(`${world}: world contract`, async () => {
    const def = WORLD_DEFS[world];
    for (const s of Object.keys(def.seeds)) assert.deepEqual(def.seeds[s].make(1), def.seeds[s].make(1));
    const w = await serveWorld(def, "s");
    try {
      const c = worldClient({ url: w.url, secret: "s" });
      const a = (await c.makeCopy("small")).copyId;
      const b = (await c.makeCopy("small")).copyId;
      const start = (await c.state(a)).data;
      const t = TASKS.find((x) => x.world === world && x.kind === "change" && x.seed === "small" && !x.setup)!;
      await t.perfect({ start: structuredClone(start), act: (n, i) => c.act(a, n, i) });
      assert.notDeepEqual((await c.state(a)).data, start);
      assert.deepEqual((await c.state(b)).data, start, "copy b didn't change");
      await c.reset(a);
      assert.deepEqual((await c.state(a)).data, start);
      await c.deleteCopy(a);
      await c.deleteCopy(b);
      assert.equal(w.rows.size, 0);
    } finally {
      await w.close();
    }
  });
}
