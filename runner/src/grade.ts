// Grading on the user's computer: read a copy's start and end data from its world, run the task's grader.
// Only the result (pass/fail, score, checks) ever leaves the machine.
import { worldClient, type WorldAddress } from "../../sdk/src/client.ts";
import { makeData, runAction, type WorldDef } from "../../sdk/src/world.ts";
import { grade, type Act, type Grade, type ScriptedAgent, type Task } from "../../tasks/kit.ts";

export async function gradeCopy(task: Task, world: WorldAddress, copyId: string, answer: string | null): Promise<Grade> {
  const { start, data } = await worldClient(world).state(copyId);
  return grade(task, { start, end: data, answer });
}

// Plays a scripted agent on a real copy through the world's control API, then grades and deletes the copy.
export async function playScripted(task: Task, world: WorldAddress, agent: ScriptedAgent<any>): Promise<{ grade: Grade; answer: string | null }> {
  const client = worldClient(world);
  const { copyId } = await client.makeCopy(task.seed, task.seedNumber ?? 1, task.setup ?? []);
  try {
    const { start } = await client.state(copyId);
    const act: Act = (name, input) => client.act(copyId, name, input);
    const answer = (await agent({ start, act })) ?? null;
    return { grade: await gradeCopy(task, world, copyId, answer), answer };
  } finally {
    await client.deleteCopy(copyId).catch(() => {});
  }
}

// The same, fully in memory (no world server): for fast tests of tasks and graders.
export async function playLocal<D>(task: Task<D>, def: WorldDef<D>, agent: ScriptedAgent<D>): Promise<{ grade: Grade; answer: string | null }> {
  const made = makeData(def, task.seed, task.seedNumber ?? 1, task.setup ?? []);
  if (!made.ok) throw new Error(made.error);
  const start = structuredClone(made.data);
  let data = made.data;
  const act: Act = async (name, input) => {
    // Like a real copy: a refused action leaves the data as it was.
    const work = structuredClone(data);
    const res = runAction(def, work, name, input);
    if (!res.ok) return { error: res.error };
    data = work;
    return { result: res.result };
  };
  const answer = (await agent({ start: structuredClone(start), act })) ?? null;
  return { grade: grade(task, { start, end: data, answer }), answer };
}

// A task across apps on real linked copies (each world served in this process), like an attempt would.
export async function playLinked(task: Task, agent: ScriptedAgent<any>): Promise<{ grade: Grade; answer: string | null; copiesLeft: number }> {
  const { serveWorld } = await import("./local-worlds.ts");
  const { LinkedCopies } = await import("./linked.ts");
  const { WORLD_DEFS } = await import("../../tasks/worlds.ts");
  const served = await Promise.all(task.worlds!.map(async (w) => [w, await serveWorld(WORLD_DEFS[w], "s")] as const));
  try {
    const worlds = Object.fromEntries(served.map(([w, s]) => [w, { url: s.url, secret: s.secret }]));
    const linked = await LinkedCopies.make(worlds, task.worlds!, task.seed, task.seedNumber ?? 1, (task.setup ?? []) as never);
    const { start } = await linked.state();
    const act: Act = async (name, input) => (await linked.act(name, input)) ?? { error: `Unknown tool ${name}` };
    const answer = (await agent({ start: structuredClone(start), act })) ?? null;
    const { data } = await linked.state();
    await linked.delete();
    return { grade: grade(task, { start, end: data, answer }), answer, copiesLeft: served.reduce((n, [, s]) => n + s.rows.size, 0) };
  } finally {
    await Promise.all(served.map(([, s]) => s.close()));
  }
}
