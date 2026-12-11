// A fake AI agent for tests: connects to an attempt's MCP link with the official MCP client (like a real agent
// would), reads the task with get_task, and plays it with the task's scripted "perfect" moves. It knows the
// moves because it can load the same task files and work out the same fake company from the seed.
// No AI is called.
//
//   node --import ../register.mjs --experimental-strip-types test/fake-agent.ts <mcp link>
//   FAKE_AGENT_MODE = perfect (default) | lazy | slow | chatty | quit | wrong
//   FAKE_AGENT_TASKS = a JSON file of rule tasks (plugged-in apps): it plays their `example` steps instead.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { readFileSync } from "node:fs";
import { TASKS } from "../../tasks/index.ts";
import { startData } from "../../tasks/worlds.ts";

const link = process.argv[2] || process.env.FURROW_MCP_URL;
if (!link) throw new Error("Pass the MCP link");
const mode = process.env.FAKE_AGENT_MODE || "perfect";

const client = new Client({ name: "furrow-fake-agent", version: "0.1.0" });
await client.connect(new StreamableHTTPClientTransport(new URL(link)));

const text = (r: any) => (r.content?.[0]?.text as string) ?? "";
const callTool = async (name: string, args: Record<string, unknown> = {}) => client.callTool({ name, arguments: args });

const { tools } = await client.listTools();
if (!tools.some((t) => t.name === "get_task") || !tools.some((t) => t.name === "submit")) throw new Error("missing get_task/submit");

const got = JSON.parse(text(await callTool("get_task")));
// A plugged-in app's task: play its example steps.
const ruleTasks: { id: string; title: string; example?: { action: string; input: Record<string, unknown> }[]; exampleAnswer?: string }[] = process.env.FAKE_AGENT_TASKS
  ? JSON.parse(readFileSync(process.env.FAKE_AGENT_TASKS, "utf8")).tasks
  : [];
const ruleTask = ruleTasks.find((t) => process.env.FURROW_TASK_ID?.endsWith(`/${t.id}`));
const task = ruleTask
  ? {
      perfect: async ({ act }: { act: (n: string, i: Record<string, unknown>) => Promise<unknown> }) => {
        for (const s of ruleTask.example ?? []) await act(s.action, s.input);
        return ruleTask.exampleAnswer;
      },
    }
  : TASKS.find((t) => t.title === got.task);
if (!task) throw new Error(`unknown task ${got.task}`);

if (mode === "lazy") {
  await callTool("submit", {});
} else if (mode === "slow") {
  await new Promise((r) => setTimeout(r, 60_000));
} else if (mode === "chatty") {
  for (let i = 0; i < 1000; i++) {
    const r: any = await callTool("list_customers", {});
    if (r.isError) break;
  }
} else if (mode === "quit") {
  await callTool("list_customers", {});
  process.exit(0);
} else {
  const act = async (name: string, input: Record<string, unknown>) => {
    const r: any = await callTool(name, input);
    return r.isError ? { error: text(r) } : { result: JSON.parse(text(r)) };
  };
  const answer = await task.perfect({ start: ruleTask ? null : startData(task as (typeof TASKS)[number]), act } as never);
  await callTool("submit", mode === "wrong" ? { answer: "nobody" } : answer ? { answer } : {});
}
await client.close();
process.exit(0);
