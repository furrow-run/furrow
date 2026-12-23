// The world contract: the small control API every app plugged into Furrow serves, so the runner can
// make private copies, reset them, read their data for grading, and let an agent take actions.
// No dependencies: worlds pass in their own storage. Phase 6 turns this into @furrow-run/sdk for app makers.
//
//   GET    /_furrow/info                          → { name, title, seeds[], actions[] }
//   POST   /_furrow/copies          { seed, seedNumber?, setup? }  → { copyId, loginUrl }
//   POST   /_furrow/copies/:id/reset                → { ok }
//   GET    /_furrow/copies/:id/state                → { data, start }
//   DELETE /_furrow/copies/:id                      → { ok }
//   GET    /_furrow/actions                         → { actions[] }
//   POST   /_furrow/copies/:id/actions/:name { input } → { result } | 400 { error }
//
// Who may call it:
//   - Furrow's own runner and the app maker's tools: header `x-furrow-secret` (the shared secret).
//   - An agent startup's runner (plugged-in apps): POST /copies needs `x-furrow-ticket`, a one-time ticket the
//     Furrow website signs with the app's secret; the answer has a `copyToken`, and calls on that copy send it
//     as `x-furrow-copy-token`. So the secret never leaves the app maker and Furrow.
//   - /info and /actions are open: they only describe the app.

/* ---------------- Inputs: a small JSON-schema subset, checked before an action runs ---------------- */

export type Schema =
  | { type: "string"; description?: string; enum?: string[]; minLength?: number; maxLength?: number }
  | { type: "number" | "integer"; description?: string; minimum?: number; maximum?: number }
  | { type: "boolean"; description?: string }
  | { type: "array"; description?: string; items: Schema; minItems?: number; maxItems?: number }
  | { type: "object"; description?: string; properties: Record<string, Schema>; required?: string[] };

export function checkInput(schema: Schema, value: unknown, path = "input"): string | null {
  switch (schema.type) {
    case "string":
      if (typeof value !== "string") return `${path} must be text`;
      if (schema.enum && !schema.enum.includes(value)) return `${path} must be one of: ${schema.enum.join(", ")}`;
      if (schema.minLength !== undefined && value.trim().length < schema.minLength) return `${path} can't be empty`;
      if (schema.maxLength !== undefined && value.length > schema.maxLength) return `${path} is too long (max ${schema.maxLength})`;
      return null;
    case "number":
    case "integer":
      if (typeof value !== "number" || !Number.isFinite(value)) return `${path} must be a number`;
      if (schema.type === "integer" && !Number.isInteger(value)) return `${path} must be a whole number`;
      if (schema.minimum !== undefined && value < schema.minimum) return `${path} must be at least ${schema.minimum}`;
      if (schema.maximum !== undefined && value > schema.maximum) return `${path} must be at most ${schema.maximum}`;
      return null;
    case "boolean":
      return typeof value === "boolean" ? null : `${path} must be true or false`;
    case "array": {
      if (!Array.isArray(value)) return `${path} must be a list`;
      if (schema.minItems !== undefined && value.length < schema.minItems) return `${path} needs at least ${schema.minItems} item(s)`;
      if (schema.maxItems !== undefined && value.length > schema.maxItems) return `${path} can have at most ${schema.maxItems} items`;
      for (let i = 0; i < value.length; i++) {
        const e = checkInput(schema.items, value[i], `${path}[${i}]`);
        if (e) return e;
      }
      return null;
    }
    case "object": {
      if (!value || typeof value !== "object" || Array.isArray(value)) return `${path} must be an object`;
      const v = value as Record<string, unknown>;
      for (const r of schema.required ?? []) if (v[r] === undefined || v[r] === null) return `${path}.${r} is required`;
      for (const k of Object.keys(v)) {
        if (!(k in schema.properties)) return `${path}.${k} is not a known field`;
        if (v[k] === undefined || v[k] === null) continue;
        const e = checkInput(schema.properties[k], v[k], `${path}.${k}`);
        if (e) return e;
      }
      return null;
    }
  }
}

/* ---------------- Defining a world ---------------- */

// An error the agent should see as a normal "that didn't work" answer (bad id, not allowed...).
export class ActionError extends Error {
  // Marks it across the import and require builds of this package, which each have their own class.
  readonly furrowRefusal = true;
}

export type ActionDef<D> = {
  name: string;
  description: string;
  input: Extract<Schema, { type: "object" }>;
  // Read-only actions never change the copy.
  readOnly?: boolean;
  // Changes `data` in place (for writes) and returns what the agent gets back. Throw ActionError for a refusal.
  run: (data: D, input: any) => unknown;
};

export type WorldDef<D> = {
  name: string;
  title: string;
  description: string;
  // Seed makers: same seed name and number → exactly the same data, every time.
  seeds: Record<string, { description: string; make: (seedNumber: number) => D }>;
  actions: ActionDef<D>[];
};

export type Setup = { action: string; input: Record<string, unknown> }[];

/* ---------------- Storage the world provides ---------------- */

export type CopyRow<D> = { id: string; seed: string; seedNumber: number; start: D; data: D; version?: number };

export interface CopyStore<D> {
  insert(row: CopyRow<D>): Promise<void>;
  get(id: string): Promise<CopyRow<D> | null>;
  // With a version (stores several servers share): saves only if the copy is still at that version, and
  // answers false if another server changed it first.
  saveData(id: string, data: D, version?: number): Promise<void | boolean>;
  delete(id: string): Promise<boolean>;
  // Stores several servers share: marks a ticket used. False if it already was.
  useTicket?(nonce: string): Promise<boolean>;
}

/* ---------------- Running actions on a copy ---------------- */

const clone = <T>(v: T): T => structuredClone(v);

// One action at a time per copy, so two quick calls can't overwrite each other's changes.
const locks = new Map<string, Promise<unknown>>();
function withLock<T>(id: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(id) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  const tail = next.catch(() => {});
  locks.set(id, tail);
  tail.then(() => {
    if (locks.get(id) === tail) locks.delete(id);
  });
  return next;
}

export type ActionResult = { ok: true; result: unknown } | { ok: false; error: string };

export function runAction<D>(def: WorldDef<D>, data: D, name: string, input: unknown): ActionResult {
  const action = def.actions.find((a) => a.name === name);
  if (!action) return { ok: false, error: `Unknown action "${name}".` };
  const problem = checkInput(action.input, input ?? {});
  if (problem) return { ok: false, error: problem };
  try {
    return { ok: true, result: action.run(data, input ?? {}) ?? null };
  } catch (e) {
    if ((e as ActionError | null)?.furrowRefusal) return { ok: false, error: (e as Error).message };
    throw e;
  }
}

export async function actOnCopy<D>(def: WorldDef<D>, store: CopyStore<D>, copyId: string, name: string, input: unknown): Promise<ActionResult | null> {
  return withLock(copyId, async () => {
    const action = def.actions.find((a) => a.name === name);
    for (let tries = 0; tries < 20; tries++) {
      const row = await store.get(copyId);
      if (!row) return null;
      // Work on a copy of the data, and only save it if the action worked, so a refused action changes nothing.
      const data = clone(row.data);
      const res = runAction(def, data, name, input);
      if (!res.ok || !action || action.readOnly) return res;
      // False: another server changed the copy in between, so do it again on the new data.
      if ((await store.saveData(copyId, data, row.version)) !== false) return res;
    }
    throw new Error("Too many calls are changing this copy at once.");
  });
}

export function makeData<D>(def: WorldDef<D>, seed: string, seedNumber: number, setup: Setup = []): { ok: true; data: D } | { ok: false; error: string } {
  const s = def.seeds[seed];
  if (!s) return { ok: false, error: `Unknown seed "${seed}". Seeds: ${Object.keys(def.seeds).join(", ")}` };
  const data = s.make(seedNumber);
  for (const step of setup) {
    const res = runAction(def, data, step.action, step.input);
    if (!res.ok) return { ok: false, error: `Setup step ${step.action} failed: ${res.error}` };
  }
  return { ok: true, data };
}

/* ---------------- The HTTP handler ---------------- */

export type HandlerOptions = {
  secret: string;
  // Plugged-in apps: the app's id on Furrow (tickets name it). Furrow's own worlds don't need it.
  appId?: string;
  // The link that opens the app's screens signed in to one copy (browser mode).
  loginUrl: (copyId: string) => string;
  newId?: () => string;
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function describeActions<D>(def: WorldDef<D>) {
  return def.actions.map((a) => ({ name: a.name, description: a.description, input: a.input, readOnly: Boolean(a.readOnly) }));
}

// Handles /_furrow/<path...>. `path` is the part after /_furrow/, split on "/".
export function worldHandler<D>(def: WorldDef<D>, store: CopyStore<D>, opts: HandlerOptions) {
  const newId = opts.newId ?? (() => `cp_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`);
  const usedNonces = new Map<string, number>();
  return async function handle(req: Request, path: string[]): Promise<Response> {
    const method = req.method.toUpperCase();
    const hasSecret = sameSecret(req.headers.get("x-furrow-secret") ?? "", opts.secret);
    const body = async () => {
      const text = await req.text();
      if (!text) return {};
      try {
        return JSON.parse(text);
      } catch {
        return null;
      }
    };
    const [a, id, b, name] = path;

    if (method === "GET" && a === "info" && path.length === 1) {
      return json({
        name: def.name,
        title: def.title,
        description: def.description,
        seeds: Object.entries(def.seeds).map(([k, v]) => ({ name: k, description: v.description })),
        actions: describeActions(def),
      });
    }
    if (method === "GET" && a === "actions" && path.length === 1) return json({ actions: describeActions(def) });

    if (a !== "copies") return json({ error: "Not found." }, 404);

    if (method === "POST" && path.length === 1) {
      if (!hasSecret) {
        const t = req.headers.get("x-furrow-ticket");
        if (!t) return json({ error: "Missing x-furrow-ticket (or x-furrow-secret)." }, 401);
        const problem = await checkTicket(t, opts.secret, opts.appId, usedNonces);
        if (problem) return json({ error: problem }, 401);
        if (store.useTicket && !(await store.useTicket(readTicket(t).nonce))) return json({ error: "This ticket was already used." }, 401);
      }
      const input = await body();
      if (!input || typeof input.seed !== "string") return json({ error: "Send { seed, seedNumber?, setup? }." }, 400);
      const seedNumber = Number.isInteger(input.seedNumber) ? input.seedNumber : 1;
      const setup = Array.isArray(input.setup) ? (input.setup as Setup) : [];
      const made = makeData(def, input.seed, seedNumber, setup);
      if (!made.ok) return json({ error: made.error }, 400);
      const copyId = newId();
      await store.insert({ id: copyId, seed: input.seed, seedNumber, start: made.data, data: clone(made.data) });
      return json({ copyId, loginUrl: opts.loginUrl(copyId), copyToken: await copyToken(opts.secret, copyId) });
    }

    if (!id) return json({ error: "Not found." }, 404);
    if (!hasSecret && !sameSecret(req.headers.get("x-furrow-copy-token") ?? "", await copyToken(opts.secret, id))) {
      return json({ error: "Wrong or missing x-furrow-copy-token for this copy." }, 401);
    }
    const row = await store.get(id);
    if (!row) return json({ error: "No such copy." }, 404);

    if (method === "DELETE" && path.length === 2) {
      await withLock(id, () => store.delete(id));
      return json({ ok: true });
    }
    if (method === "POST" && b === "reset" && path.length === 3) {
      await withLock(id, () => store.saveData(id, clone(row.start)));
      return json({ ok: true });
    }
    if (method === "GET" && b === "state" && path.length === 3) {
      return json({ seed: row.seed, seedNumber: row.seedNumber, data: row.data, start: row.start });
    }
    if (method === "POST" && b === "actions" && name && path.length === 4) {
      const input = await body();
      if (input === null) return json({ error: "The body must be JSON: { input }." }, 400);
      const res = await actOnCopy(def, store, id, name, input.input ?? {});
      if (!res) return json({ error: "No such copy." }, 404);
      return res.ok ? json({ result: res.result }) : json({ error: res.error }, 400);
    }
    return json({ error: "Not found." }, 404);
  };
}

/* ---------------- Tickets and copy tokens (WebCrypto, so this runs anywhere) ---------------- */

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function hmac(secret: string, text: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text))));
}

export const copyToken = (secret: string, copyId: string) => hmac(secret, `copy:${copyId}`);

export type TicketBody = { app: string; nonce: string; exp: number };

// Furrow's website makes these (one per attempt) with the app's secret.
export async function makeTicket(secret: string, body: TicketBody): Promise<string> {
  const payload = b64url(new TextEncoder().encode(JSON.stringify(body)));
  return `${payload}.${await hmac(secret, payload)}`;
}

const readTicket = (ticket: string): TicketBody => JSON.parse(new TextDecoder().decode(fromB64url(ticket.split(".")[0])));

// What's wrong with a ticket, or null if it's good. Each ticket works once (until it expires).
export async function checkTicket(ticket: string, secret: string, appId: string | undefined, used: Map<string, number>): Promise<string | null> {
  const [payload, sig] = ticket.split(".");
  if (!payload || !sig || !sameSecret(sig, await hmac(secret, payload))) return "This ticket isn't signed for this app.";
  let body: TicketBody;
  try {
    body = readTicket(ticket);
  } catch {
    return "This ticket can't be read.";
  }
  if (appId && body.app !== appId) return "This ticket is for another app.";
  const now = Date.now();
  if (typeof body.exp !== "number" || body.exp < now) return "This ticket has expired.";
  for (const [n, exp] of used) if (exp < now) used.delete(n);
  if (used.has(body.nonce)) return "This ticket was already used.";
  used.set(body.nonce, body.exp);
  return null;
}

/* ---------------- Seeded randomness for seed makers ---------------- */

// mulberry32: tiny, fast, and the same numbers for the same seed on every machine.
export function rng(seed: number) {
  let a = seed >>> 0 || 0x9e3779b9;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)),
    pick: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)],
    chance: (p: number) => next() < p,
  };
}
