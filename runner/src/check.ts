// `furrow check`: runs the world contract checks against an app on this computer, with its own secret.
// It proves the app can be plugged in: copies can be made, read, reset and deleted; two copies never see
// each other's data; every task is valid and its example steps actually pass it (and doing nothing fails it).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { WorldCallError, worldClient, type WorldAddress } from "../../sdk/src/client.ts";
import { grade } from "../../tasks/kit.ts";
import { compileRuleTask, validateRuleTask, type RuleTask } from "../../tasks/rules.ts";

export type CheckLine = { ok: boolean; label: string; detail?: string };

export type AppConfig = { world?: string; tasks: string; url: string; appId?: string };

export function readConfig(root: string): { config: AppConfig; secret: string; tasks: RuleTask[] } {
  const cfgPath = join(root, "furrow.json");
  if (!existsSync(cfgPath)) throw new Error("No furrow.json here. Run `npx furrow init` first.");
  const config = JSON.parse(readFileSync(cfgPath, "utf8")) as AppConfig;
  let secret = process.env.FURROW_SECRET ?? "";
  for (const f of [".env.local", ".env"]) {
    if (secret) break;
    const p = join(root, f);
    if (existsSync(p)) secret = /^FURROW_SECRET=(.+)$/m.exec(readFileSync(p, "utf8"))?.[1]?.trim() ?? "";
  }
  if (!secret) throw new Error("No FURROW_SECRET in .env.local, .env or the environment.");
  const tasksPath = join(root, config.tasks ?? "furrow.tasks.json");
  const tasks = existsSync(tasksPath) ? ((JSON.parse(readFileSync(tasksPath, "utf8")) as { tasks: RuleTask[] }).tasks ?? []) : [];
  return { config, secret, tasks };
}

export async function checkApp(world: WorldAddress, tasks: RuleTask[]): Promise<CheckLine[]> {
  const out: CheckLine[] = [];
  const add = (ok: boolean, label: string, detail?: string) => out.push({ ok, label, detail });
  const c = worldClient(world);

  let info;
  try {
    info = await c.info();
  } catch (e) {
    add(false, `the app answers at ${world.url}/_furrow/info`, e instanceof WorldCallError ? e.message : `${(e as Error).message}. Is the app running?`);
    return out;
  }
  if (!Array.isArray(info?.seeds) || !Array.isArray(info?.actions)) {
    add(false, `the app answers at ${world.url}/_furrow/info`, "Something answered, but not Furrow's routes. Is another app running there? If your app is on another port, pass --url.");
    return out;
  }
  add(true, `the app answers at ${world.url}/_furrow/info`);
  add(info.seeds.length > 0, `it has seeds (${info.seeds.map((s) => s.name).join(", ") || "none"})`);
  const badActions = info.actions.filter((a) => !a.name || !a.description || (a.input as { type?: string })?.type !== "object");
  add(info.actions.length > 0 && badActions.length === 0, `${info.actions.length} actions, each with a description and an input schema`, badActions.map((a) => a.name).join(", "));

  // Copies: make one per seed, the starting data comes back, delete works.
  for (const s of info.seeds) {
    try {
      const { copyId } = await c.makeCopy(s.name, 1);
      const st = await c.state(copyId);
      add(JSON.stringify(st.data) === JSON.stringify(st.start), `seed "${s.name}": a copy starts with its seed data`);
      await c.deleteCopy(copyId);
      const gone = await c.state(copyId).then(() => false, () => true);
      add(gone, `seed "${s.name}": a deleted copy is gone`);
      const again = await c.makeCopy(s.name, 1);
      const st2 = await c.state(again.copyId);
      add(JSON.stringify(st2.start) === JSON.stringify(st.start), `seed "${s.name}": the same seed makes the same data`);
      await c.deleteCopy(again.copyId);
    } catch (e) {
      add(false, `seed "${s.name}": copies work`, (e as Error).message);
    }
  }

  // Tasks: valid, and their example steps pass them on a fresh copy; doing nothing fails them.
  const seeds = info.seeds.map((s) => s.name);
  add(tasks.length > 0, `${tasks.length} task(s) in the tasks file`);
  const ids = new Set<string>();
  let changer: RuleTask | null = null;
  for (const t of tasks) {
    const problems = validateRuleTask(t, seeds);
    if (ids.has(t.id)) problems.push("id is used twice");
    ids.add(t.id);
    if (problems.length) {
      add(false, `task ${t.id ?? "?"} is valid`, problems.join(" "));
      continue;
    }
    const task = compileRuleTask(t, info.name);
    const play = async (doIt: boolean) => {
      const { copyId } = await c.makeCopy(t.seed, t.seedNumber ?? 1, t.setup ?? []);
      try {
        const { start } = await c.state(copyId);
        const answer = doIt ? ((await task.perfect({ start, act: (n, i) => c.act(copyId, n, i) })) ?? null) : null;
        const { data } = await c.state(copyId);
        return grade(task, { start, end: data, answer });
      } finally {
        await c.deleteCopy(copyId).catch(() => {});
      }
    };
    if (!t.example && !t.exampleAnswer) {
      add(false, `task ${t.id}: has example steps`, "Add `example` (and `exampleAnswer` for questions) so the task is proven doable.");
      continue;
    }
    try {
      const good = await play(true);
      add(good.passed, `task ${t.id}: its example passes`, good.checks.filter((x) => !x.passed).map((x) => `${x.name}: ${x.reason}`).join("; "));
      const lazy = await play(false);
      add(!lazy.passed, `task ${t.id}: doing nothing fails`, "The checks pass even when the agent does nothing.");
      if (t.kind === "change" && t.example?.length && !changer) changer = t;
    } catch (e) {
      add(false, `task ${t.id}: can be played`, (e as Error).message);
    }
  }

  // Copies stay apart, and reset brings back the start: play a changing task on copy A only.
  if (changer) {
    try {
      const a = await c.makeCopy(changer.seed, changer.seedNumber ?? 1, changer.setup ?? []);
      const b = await c.makeCopy(changer.seed, changer.seedNumber ?? 1, changer.setup ?? []);
      const before = await c.state(b.copyId);
      for (const s of changer.example ?? []) await c.act(a.copyId, s.action, s.input);
      const aAfter = await c.state(a.copyId);
      const bAfter = await c.state(b.copyId);
      add(JSON.stringify(aAfter.data) !== JSON.stringify(aAfter.start), "actions change the copy they're sent to");
      add(JSON.stringify(bAfter.data) === JSON.stringify(before.data), "two copies never see each other's data");
      await c.reset(a.copyId);
      const reset = await c.state(a.copyId);
      add(JSON.stringify(reset.data) === JSON.stringify(reset.start), "reset brings back the starting data");
      await c.deleteCopy(a.copyId);
      await c.deleteCopy(b.copyId);
    } catch (e) {
      add(false, "copies stay apart and reset", (e as Error).message);
    }
  } else {
    add(false, "copies stay apart and reset", "Needs at least one change task with example steps to test it.");
  }
  return out;
}
