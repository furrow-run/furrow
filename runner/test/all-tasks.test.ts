// Every task in every world: what the agent is told is real text, ids are unique, and the start data builds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TASKS } from "../../tasks/index.ts";
import { startData } from "../../tasks/worlds.ts";

test("every task's instructions are text, from its own starting data", () => {
  assert.equal(new Set(TASKS.map((t) => t.id)).size, TASKS.length, "task ids are unique");
  for (const t of TASKS) {
    const text = t.instructions(startData(t) as never);
    assert.equal(typeof text, "string", t.id);
    assert.ok(text.length > 15 && !text.includes("=>") && !text.includes("undefined") && !text.includes("[object"), `${t.id}: ${text.slice(0, 80)}`);
  }
  console.log(`${TASKS.length} tasks: ${[...new Set(TASKS.map((t) => t.world))].map((w) => `${w} ${TASKS.filter((t) => t.world === w).length}`).join(", ")}`);
});
