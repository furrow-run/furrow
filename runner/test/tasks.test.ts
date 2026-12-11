// Every task, three scripted agents: "perfect" must pass with score 1, "lazy" (does nothing) must fail, and
// "careless" (does the job, then changes one unrelated record) must fail the "nothing else was damaged" check.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { TASKS } from "../../tasks/index.ts";
import { LEDGERLY } from "../../worlds/ledgerly/src/world/index.ts";
import { worldHandler, type CopyRow, type CopyStore } from "../../sdk/src/world.ts";
import { playLocal, playScripted } from "../src/grade.ts";
import type { ScriptedAgent } from "../../tasks/kit.ts";

const lazy: ScriptedAgent<any> = async () => {};

// Does the job, then renames a customer nobody asked about.
const careless =
  (perfect: ScriptedAgent<any>): ScriptedAgent<any> =>
  async (ctx) => {
    const answer = await perfect(ctx);
    const victim = ctx.start.customers.filter((c: { mergedInto: string | null }) => !c.mergedInto)[3];
    await ctx.act("update_customer", { customer_id: victim.id, name: `${victim.name} (old)` });
    return answer ?? undefined;
  };

test("there are about 30 Ledgerly tasks, with unique ids and a few question tasks", () => {
  const ledgerly = TASKS.filter((t) => t.world === "ledgerly");
  assert.ok(ledgerly.length >= 30, `${ledgerly.length} tasks`);
  assert.equal(new Set(ledgerly.map((t) => t.id)).size, ledgerly.length);
  assert.ok(ledgerly.filter((t) => t.kind === "answer").length >= 5);
  for (const t of ledgerly) assert.ok(t.instructions(LEDGERLY.seeds[t.seed].make(t.seedNumber ?? 1)).length > 10, t.id);
});

for (const task of TASKS.filter((t) => t.world === "ledgerly")) {
  test(`${task.id}: perfect passes, lazy fails, careless is caught`, async () => {
    const p = await playLocal(task, LEDGERLY, task.perfect);
    assert.equal(p.grade.passed, true, `perfect failed: ${JSON.stringify(p.grade.checks.filter((c) => !c.passed))}`);
    assert.equal(p.grade.score, 1);

    const l = await playLocal(task, LEDGERLY, lazy);
    assert.equal(l.grade.passed, false, "lazy passed");

    const c = await playLocal(task, LEDGERLY, careless(task.perfect));
    assert.equal(c.grade.passed, false, "careless passed");
    const damage = c.grade.checks.find((x) => x.name === "nothing else was damaged");
    assert.equal(damage?.passed, false, "damage not caught");
    assert.ok(c.grade.score < 1 && c.grade.score > 0);
  });
}

test("the grader runner works on real copies over HTTP (world contract)", async () => {
  // A Ledgerly control API in this process, with an in-memory store.
  const rows = new Map<string, CopyRow<any>>();
  const store: CopyStore<any> = {
    insert: async (r) => void rows.set(r.id, structuredClone(r)),
    get: async (id) => structuredClone(rows.get(id) ?? null),
    saveData: async (id, data) => void (rows.get(id)!.data = structuredClone(data)),
    delete: async (id) => rows.delete(id),
  };
  const handle = worldHandler(LEDGERLY, store, { secret: "s", loginUrl: (id) => `http://x/open?copy=${id}` });
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const c of req) body += c;
    const out = await handle(
      new Request(`http://local${req.url}`, { method: req.method, headers: req.headers as Record<string, string>, body: body || undefined }),
      (req.url ?? "").replace(/^\/_furrow\//, "").split("/"),
    );
    res.writeHead(out.status, { "content-type": "application/json" });
    res.end(await out.text());
  });
  await new Promise<void>((r) => server.listen(0, r));
  const port = (server.address() as { port: number }).port;
  try {
    const world = { url: `http://localhost:${port}`, secret: "s" };
    for (const id of ["ledgerly/record-payments-batch", "ledgerly/merge-and-remind", "ledgerly/answer-total-overdue"]) {
      const task = TASKS.find((t) => t.id === id)!;
      const p = await playScripted(task, world, task.perfect);
      assert.equal(p.grade.passed, true, `${id}: ${JSON.stringify(p.grade.checks)}`);
      const l = await playScripted(task, world, lazy);
      assert.equal(l.grade.passed, false);
    }
    assert.equal(rows.size, 0, "every copy was deleted");
  } finally {
    server.close();
  }
});
