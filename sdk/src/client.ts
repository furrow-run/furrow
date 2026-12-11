// Calls to a world's control API (the world contract in world.ts), used by Furrow's runner and website.
// No dependencies: plain fetch.
//
// Two ways in: Furrow's own worlds (and an app maker's own tools) use the shared secret; an agent startup's
// runner gets a one-time ticket from the Furrow website for each copy, then uses the copy token it gets back.

export type TicketResult = { result: string; reason?: string; appBroke: boolean; failedChecks?: string[] };

export type WorldAddress = {
  url: string;
  secret?: string;
  // Plugged-in apps: gets a one-time ticket for a new copy (the id lets the try be reported afterwards).
  ticket?: (ctx: { taskId?: string; runId?: string }) => Promise<string | { ticket: string; id?: string }>;
  // Plugged-in apps: tells Furrow how a try went (if the app broke, the tokens go back).
  report?: (ticketId: string, r: TicketResult) => Promise<void>;
  // How long making, resetting or deleting a copy may take (PC worlds open a whole sandbox). Default 15 s.
  copyTimeoutMs?: number;
};

export type WorldInfo = {
  name: string;
  title: string;
  description: string;
  seeds: { name: string; description: string }[];
  actions: { name: string; description: string; input: unknown; readOnly: boolean }[];
};

export class WorldCallError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

// Copy tokens handed back when a copy was made with a ticket, by world address + copy id.
const copyTokens = new Map<string, string>();
const tokenKey = (w: WorldAddress, copyId: string) => `${w.url}|${copyId}`;

async function call<T>(w: WorldAddress, method: string, path: string, body?: unknown, timeoutMs = 15_000, extra: Record<string, string> = {}): Promise<T> {
  const headers: Record<string, string> = { "content-type": "application/json", ...extra };
  if (w.secret) headers["x-furrow-secret"] = w.secret;
  const copyId = /^copies\/([^/]+)/.exec(path)?.[1];
  if (copyId && copyTokens.has(tokenKey(w, copyId))) headers["x-furrow-copy-token"] = copyTokens.get(tokenKey(w, copyId))!;
  const res = await fetch(`${w.url.replace(/\/+$/, "")}/_furrow/${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new WorldCallError(json.error || `HTTP ${res.status}`, res.status);
  return json as T;
}

export const worldClient = (w: WorldAddress) => ({
  info: () => call<WorldInfo>(w, "GET", "info", undefined, 5_000),
  makeCopy: async (seed: string, seedNumber = 1, setup: { action: string; input: Record<string, unknown> }[] = [], ctx: { taskId?: string; runId?: string } = {}) => {
    const extra: Record<string, string> = {};
    let ticketId: string | undefined;
    if (!w.secret && w.ticket) {
      const t = await w.ticket(ctx);
      extra["x-furrow-ticket"] = typeof t === "string" ? t : t.ticket;
      ticketId = typeof t === "string" ? undefined : t.id;
    }
    try {
      const made = await call<{ copyId: string; loginUrl: string; copyToken?: string }>(w, "POST", "copies", { seed, seedNumber, setup }, w.copyTimeoutMs ?? 15_000, extra);
      if (made.copyToken) copyTokens.set(tokenKey(w, made.copyId), made.copyToken);
      return { ...made, ticketId };
    } catch (e) {
      // The ticket was paid for but the app couldn't make the copy: that's the app breaking.
      if (ticketId && w.report) await w.report(ticketId, { result: "errored", reason: `copy wouldn't open: ${(e as Error).message}`, appBroke: true }).catch(() => {});
      throw e;
    }
  },
  reset: (copyId: string) => call<{ ok: true }>(w, "POST", `copies/${copyId}/reset`, undefined, w.copyTimeoutMs ?? 15_000),
  state: <D = unknown>(copyId: string) => call<{ seed: string; seedNumber: number; data: D; start: D }>(w, "GET", `copies/${copyId}/state`),
  deleteCopy: async (copyId: string) => {
    const res = await call<{ ok: true }>(w, "DELETE", `copies/${copyId}`, undefined, w.copyTimeoutMs ?? 15_000);
    copyTokens.delete(tokenKey(w, copyId));
    return res;
  },
  // Returns the action's result, or { error } when the world refused it (a normal answer for an agent).
  act: async (copyId: string, action: string, input: Record<string, unknown>): Promise<{ result: unknown } | { error: string }> => {
    try {
      return await call<{ result: unknown }>(w, "POST", `copies/${copyId}/actions/${encodeURIComponent(action)}`, { input });
    } catch (e) {
      if (e instanceof WorldCallError && e.status === 400) return { error: e.message };
      throw e;
    }
  },
});

export { makeTicket } from "./world.ts";
