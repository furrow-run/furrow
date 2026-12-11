// Using the runner from code instead of the command line:
//
//   import { run } from "furrow";
//   const { summary } = await run({ agent: "python my_agent.py", tasks: "app_xxxx", tries: 2, key: process.env.FURROW_API_KEY });
//
// Same thing as `npx furrow run`: everything runs on this computer, and only the summary is uploaded (with a key).
import { lastRunResult, main, resultJson, setQuiet } from "./cli.ts";
import { listRuns, loadRun, summarize } from "./run.ts";
import { exportRun } from "./replay.ts";

export type RunOptions = {
  agent: string;
  tasks?: string | string[];
  tries?: number;
  mode?: "tools" | "browser";
  concurrency?: number;
  name?: string;
  key?: string;
  api?: string;
  // Print progress like the command line does (off by default).
  verbose?: boolean;
};

export async function run(opts: RunOptions) {
  const argv = ["run", "--agent", opts.agent];
  if (opts.tasks) argv.push("--tasks", Array.isArray(opts.tasks) ? opts.tasks.join(",") : opts.tasks);
  if (opts.tries) argv.push("--tries", String(opts.tries));
  if (opts.mode) argv.push("--mode", opts.mode);
  if (opts.concurrency) argv.push("--concurrency", String(opts.concurrency));
  if (opts.name) argv.push("--name", opts.name);
  if (opts.key) argv.push("--key", opts.key);
  if (opts.api) argv.push("--api", opts.api);
  setQuiet(!opts.verbose);
  try {
    await main(argv);
  } finally {
    setQuiet(false);
  }
  const r = lastRunResult();
  if (!r) throw new Error("The run didn't start.");
  return resultJson(r);
}

export const runs = () => listRuns().map((r) => ({ id: r.id, status: r.status, agentName: r.agentName, summary: summarize(r) }));
export const show = (runId: string) => resultJson(loadRun(runId));
export const exportFiles = (runId: string, format: "json" | "openai" | "tinker") => exportRun(loadRun(runId), format);
