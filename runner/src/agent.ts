// Starts the user's agent for one attempt, with their own command (`--agent "python my_agent.py"`).
// The attempt's MCP link is passed three ways, so any agent can pick it up: in place of {link} in the command
// (or added as the last argument when there's no {link}), and as FURROW_MCP_URL in the environment.
import { spawn, type ChildProcess } from "node:child_process";

export type AgentRun = { child: ChildProcess; exited: Promise<{ code: number | null; error: string | null }>; log: () => string };

export function startAgent(command: string, link: string, extraEnv: Record<string, string> = {}): AgentRun {
  const full = command.includes("{link}") ? command.split("{link}").join(quote(link)) : `${command} ${quote(link)}`;
  const child = spawn(full, {
    shell: true,
    env: { ...process.env, FURROW_MCP_URL: link, ...extraEnv },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  let log = "";
  const keep = (d: Buffer) => {
    log += d.toString();
    if (log.length > 50_000) log = log.slice(-50_000);
  };
  child.stdout?.on("data", keep);
  child.stderr?.on("data", keep);
  const exited = new Promise<{ code: number | null; error: string | null }>((resolve) => {
    child.on("error", (e) => resolve({ code: null, error: e.message }));
    child.on("exit", (code) => resolve({ code, error: null }));
  });
  return { child, exited, log: () => log };
}

// Stops the agent and anything it started.
export function stopAgent(run: AgentRun) {
  if (run.child.exitCode !== null || !run.child.pid) return;
  if (process.platform === "win32") spawn("taskkill", ["/pid", String(run.child.pid), "/t", "/f"], { windowsHide: true, stdio: "ignore" });
  else run.child.kill("SIGTERM");
}

const quote = (s: string) => (process.platform === "win32" ? `"${s}"` : `'${s.replace(/'/g, "'\\''")}'`);
