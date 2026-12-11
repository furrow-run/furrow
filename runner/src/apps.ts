// Plugged-in apps, as the runner sees them: the app's address and tasks come from the Furrow website (with
// the team's API key). The app's secret never comes down: for each copy the runner asks the website for a
// one-time ticket, and the app only makes a copy for a good ticket.
import type { WorldAddress } from "../../sdk/src/client.ts";
import { compileRuleTask, type RuleTask } from "../../tasks/rules.ts";
import type { Task } from "../../tasks/kit.ts";

export type RemoteApp = { id: string; name: string; url: string; status: string; priceTokens?: number };

// No tokens left: the run stops instead of failing every remaining try.
export class OutOfTokens extends Error {}

async function api<T>(base: string, key: string, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${base.replace(/\/+$/, "")}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(20_000),
  }).catch((e: Error) => {
    throw new Error(`Couldn't reach ${base}: ${e.message}`);
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (res.status === 402) throw new OutOfTokens(json.error || "Not enough tokens.");
  if (!res.ok) throw new Error(json.error || `HTTP ${res.status} from ${path}`);
  return json;
}

export const isAppWorld = (world: string) => world.startsWith("app_");

export async function fetchApp(base: string, key: string, appId: string): Promise<{ app: RemoteApp; tasks: Task[] }> {
  const got = await api<{ app: RemoteApp; tasks: RuleTask[] }>(base, key, `/api/v1/apps/${encodeURIComponent(appId)}`);
  return { app: got.app, tasks: got.tasks.map((t) => compileRuleTask(t, got.app.id)) };
}

// Each new copy costs the app's price in tokens (taken when the ticket is made); a try where the app broke is
// reported so the tokens go back.
export function appWorld(base: string, key: string, app: RemoteApp): WorldAddress {
  return {
    url: app.url,
    ticket: async ({ taskId, runId }) => {
      const t = await api<{ ticket: string; ticketId: string }>(base, key, `/api/v1/apps/${encodeURIComponent(app.id)}/tickets`, { method: "POST", body: JSON.stringify({ taskId, runId }) });
      return { ticket: t.ticket, id: t.ticketId };
    },
    report: async (ticketId, r) => {
      await api(base, key, `/api/v1/tickets/${encodeURIComponent(ticketId)}/result`, { method: "POST", body: JSON.stringify(r) });
    },
  };
}

export async function pushTasks(base: string, key: string, appId: string, tasks: RuleTask[]): Promise<{ saved: number }> {
  return api<{ saved: number }>(base, key, `/api/v1/apps/${encodeURIComponent(appId)}/tasks`, { method: "POST", body: JSON.stringify({ tasks }) });
}
