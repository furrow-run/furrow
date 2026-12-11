// Rule tasks (no code): paths, every rule, allowed changes, and that a rule task grades the same as the
// matching code task on Ledgerly.
import { test } from "node:test";
import assert from "node:assert/strict";
import { compileRuleTask, parseAllow, resolve, validateRuleTask, type RuleTask } from "../../tasks/rules.ts";
import { TASKS } from "../../tasks/index.ts";
import { LEDGERLY } from "../../worlds/ledgerly/src/world/index.ts";
import { playLocal } from "../src/grade.ts";

const data = { invoices: [{ id: "a", status: "paid", total: 10 }, { id: "b", status: "sent", total: 20 }], settings: { tz: "UTC" }, tags: ["x", "y"] };

test("paths find values, filters can match many", () => {
  assert.deepEqual(resolve(data, "invoices[id=a].status"), ["paid"]);
  assert.deepEqual(resolve(data, "invoices[*].total"), [10, 20]);
  assert.deepEqual(resolve(data, "invoices[1].id"), ["b"]);
  assert.deepEqual(resolve(data, "settings.tz"), ["UTC"]);
  assert.deepEqual(resolve(data, "invoices[status=paid]").length, 1);
  assert.deepEqual(resolve(data, "nope.x"), []);
  assert.deepEqual(parseAllow("invoices[id=12].status"), { coll: "invoices", addOnly: false, filter: { k: "id", v: "12" }, field: "status" });
  assert.deepEqual(parseAllow("notes[+]")?.addOnly, true);
});

test("validation explains what's wrong", () => {
  const bad = validateRuleTask({ id: "X Y", title: "", instructions: "", seed: "z", difficulty: "hard!", kind: "answer", checks: [{ op: "equals", path: "a" }] }, ["default"]);
  assert.ok(bad.some((e) => e.startsWith("id:")));
  assert.ok(bad.some((e) => e.includes("isn't one of the app's seeds")));
  assert.ok(bad.some((e) => e.includes("value is needed")));
  assert.ok(bad.some((e) => e.includes("question task needs")));
});

// The same job as the code task "ledgerly/update-email", written as rules.
test("a rule task grades the same as the code task it copies", async () => {
  const code = TASKS.find((t) => t.id === "ledgerly/update-email")!;
  const start = LEDGERLY.seeds.small.make(1);
  const who = start.customers[4];
  const email = `billing@${who.email.split("@")[1]}`;
  const rules: RuleTask = {
    id: "update-email-rules",
    title: "Update a customer's billing email",
    instructions: code.instructions(start),
    seed: "small",
    difficulty: "easy",
    kind: "change",
    checks: [{ name: "email updated", path: `customers[id=${who.id}].email`, op: "equals", value: email }],
    allow: [`customers[id=${who.id}].email`],
    example: [{ action: "update_customer", input: { customer_id: who.id, email } }],
  };
  assert.deepEqual(validateRuleTask(rules, Object.keys(LEDGERLY.seeds)), []);
  const task = compileRuleTask(rules, "ledgerly");
  const careless = (perfect: typeof task.perfect): typeof task.perfect => async (ctx) => {
    await perfect(ctx);
    await ctx.act("update_customer", { customer_id: start.customers[1].id, name: "Renamed" });
  };
  for (const [agent, codeAgent] of [
    [task.perfect, code.perfect],
    [async () => {}, async () => {}],
    [careless(task.perfect), careless(code.perfect as typeof task.perfect)],
  ] as const) {
    const a = await playLocal(task, LEDGERLY as never, agent);
    const b = await playLocal(code, LEDGERLY, codeAgent as never);
    assert.equal(a.grade.passed, b.grade.passed);
    assert.equal(a.grade.score, b.grade.score);
    assert.deepEqual(a.grade.checks.map((c) => c.passed), b.grade.checks.map((c) => c.passed));
  }
});

test("question rules: answer_number with tolerance, answer_contains", async () => {
  const t = compileRuleTask(
    { id: "q", title: "q", instructions: "how many?", seed: "small", difficulty: "easy", kind: "answer", checks: [{ op: "answer_number", value: 12.5, tolerance: 0.01 }], exampleAnswer: "about $12.50" },
    "ledgerly",
  );
  assert.equal((await playLocal(t, LEDGERLY as never, t.perfect)).grade.passed, true);
  assert.equal((await playLocal(t, LEDGERLY as never, async () => "13")).grade.passed, false);
});
