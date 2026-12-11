// Worlds served from the runner's own process with an in-memory store: the fastest way to run tools-mode
// attempts on the user's computer (nothing to install or start). Same contract code as the world apps.
import { createServer } from "node:http";
import { worldHandler, type CopyRow, type CopyStore, type WorldDef } from "../../sdk/src/world.ts";
import { WORLD_DEFS } from "../../tasks/worlds.ts";

export async function serveWorld(def: WorldDef<any>, secret = "test-secret") {
  const rows = new Map<string, CopyRow<any>>();
  const store: CopyStore<any> = {
    insert: async (r) => void rows.set(r.id, structuredClone(r)),
    get: async (id) => structuredClone(rows.get(id) ?? null),
    saveData: async (id, data) => void (rows.get(id)!.data = structuredClone(data)),
    delete: async (id) => rows.delete(id),
  };
  let port = 0;
  const handle = worldHandler(def, store, { secret, loginUrl: (id) => `http://localhost:${port}/open?copy=${id}` });
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const c of req) body += c;
    const out = await handle(
      new Request(`http://local${req.url}`, { method: req.method, headers: req.headers as Record<string, string>, body: body || undefined }),
      (req.url ?? "").replace(/^\/_furrow\//, "").split("?")[0].split("/"),
    );
    res.writeHead(out.status, { "content-type": "application/json" });
    res.end(await out.text());
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  port = (server.address() as { port: number }).port;
  return { url: `http://127.0.0.1:${port}`, secret, rows, close: () => new Promise<void>((r) => server.close(() => r())) };
}

// Starts every world the given tasks need. Returns their addresses for the engine and a way to stop them.
export async function startLocalWorlds(names: string[]) {
  const served = await Promise.all([...new Set(names)].map(async (n) => [n, await serveWorld(WORLD_DEFS[n], cryptoSecret())] as const));
  return {
    worlds: Object.fromEntries(served.map(([n, s]) => [n, { url: s.url, secret: s.secret }])),
    copies: () => served.reduce((sum, [, s]) => sum + s.rows.size, 0),
    close: () => Promise.all(served.map(([, s]) => s.close())),
  };
}

const cryptoSecret = () => globalThis.crypto.randomUUID();
