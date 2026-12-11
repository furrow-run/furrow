// One attempt from start to grade: make the copy and link, start the user's agent with it, wait until the
// attempt ends (submitted, out of steps or time) or the agent quits (then it's ended and graded anyway),
// and stop the agent.
import type { Task } from "../../tasks/kit.ts";
import { startAgent, stopAgent } from "./agent.ts";
import type { AttemptRecord, Engine } from "./engine.ts";
import { saveAttempt } from "./results.ts";

export type AttemptOptions = { agent: string; mode?: "tools" | "browser" | "pc"; resultsDir?: string; env?: Record<string, string> };

export async function runAttempt(engine: Engine, task: Task, opts: AttemptOptions): Promise<AttemptRecord & { agentLog: string }> {
  const { id, link, done } = await engine.start(task, opts.mode ?? "tools");
  const agent = startAgent(opts.agent, link, { FURROW_TASK_ID: task.id, FURROW_ATTEMPT_ID: id, ...(opts.env ?? {}) });
  const first = await Promise.race([done.then(() => "done" as const), agent.exited.then(() => "agent" as const)]);
  if (first === "agent") {
    const exit = await agent.exited;
    // Give a just-sent submit a moment to finish before ending it ourselves.
    await Promise.race([done, new Promise((r) => setTimeout(r, 500))]);
    engine.end(id, exit.error ? `agent didn't start: ${exit.error}` : "agent quit");
  }
  const rec = await done;
  stopAgent(agent);
  if (opts.resultsDir) saveAttempt(opts.resultsDir, rec);
  engine.forget(id);
  return { ...rec, agentLog: agent.log() };
}
