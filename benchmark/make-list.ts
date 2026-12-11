// Writes tasks.json: every Furrow Bench task with its world, difficulty, kind and the exact instructions the agent
// gets (worked out from the task's fixed starting data). Run: node --import ../runner/register.mjs make-list.ts
import { writeFileSync } from "node:fs";
import { BENCHMARK, benchmarkTasks } from "../tasks/benchmark.ts";
import { instructionsFor } from "../tasks/worlds.ts";

const tasks = benchmarkTasks().map((t) => ({
  id: t.id,
  title: t.title,
  worlds: t.worlds ?? [t.world],
  seed: t.seed,
  difficulty: t.difficulty,
  kind: t.kind === "answer" ? "question" : "change",
  maxSteps: t.maxSteps,
  timeLimitSec: t.timeLimitSec,
  instructions: instructionsFor(t),
}));
writeFileSync(new URL("./tasks.json", import.meta.url), `${JSON.stringify({ id: BENCHMARK.id, title: BENCHMARK.title, tasks }, null, 2)}\n`);
console.log(`Wrote tasks.json (${tasks.length} tasks).`);
