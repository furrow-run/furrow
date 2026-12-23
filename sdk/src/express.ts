// Express (or anything with (req, res, next) middleware):
//
//   import { furrowExpress } from "@furrow-run/sdk/express";
//   import { world } from "./furrow/world.js";
//   app.use(furrowExpress(world));
//
// It only answers requests under /_furrow/ and leaves everything else to your app.
import { worldHandler, type CopyStore, type HandlerOptions, type WorldDef } from "./world.ts";
import { defaultStore } from "./stores.ts";
import { existsSync, readFileSync } from "node:fs";

export type FurrowOptions<D> = Partial<HandlerOptions> & { store?: CopyStore<D> };

type Req = { method: string; url: string; originalUrl?: string; headers: Record<string, string | string[] | undefined>; body?: unknown } & AsyncIterable<Buffer>;
type Res = { statusCode: number; setHeader: (k: string, v: string) => void; end: (body?: string) => void };

// Express doesn't read .env by itself, and that's where `furrow init` writes the secret. Only the FURROW_ lines
// are read, and what's already set wins.
function readEnvFiles() {
  for (const f of [".env.local", ".env"]) {
    if (!existsSync(f)) continue;
    for (const [, k, v] of readFileSync(f, "utf8").matchAll(/^\s*(FURROW_\w+)\s*=\s*(.*?)\s*$/gm)) process.env[k] ??= v.replace(/^(["'])(.*)\1$/, "$2");
  }
}

export function furrowExpress<D>(def: WorldDef<D>, opts: FurrowOptions<D> = {}) {
  let handle: ReturnType<typeof worldHandler<D>> | null = null;
  return async function furrow(req: Req, res: Res, next: (e?: unknown) => void) {
    const url = req.originalUrl ?? req.url;
    if (!url.startsWith("/_furrow/")) return next();
    try {
      if (!handle) {
        const store = opts.store ?? defaultStore<D>();
        if ("error" in store) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          return res.end(JSON.stringify(store));
        }
        readEnvFiles();
        const secret = opts.secret ?? process.env.FURROW_SECRET;
        if (!secret) throw new Error("Set FURROW_SECRET (npx furrow init writes it to .env).");
        const base = (process.env.FURROW_APP_URL ?? "").replace(/\/+$/, "");
        handle = worldHandler(def, store, {
          secret,
          appId: opts.appId ?? process.env.FURROW_APP_ID,
          loginUrl: opts.loginUrl ?? ((id) => `${base}/?furrow_copy=${encodeURIComponent(id)}`),
          newId: opts.newId,
        });
      }
      // The body may already have been read by express.json(); if not, read it here.
      let body = "";
      if (req.body !== undefined && typeof req.body === "object" && Object.keys(req.body as object).length) body = JSON.stringify(req.body);
      else if (typeof req.body === "string") body = req.body;
      else if (!["GET", "HEAD"].includes(req.method)) for await (const c of req) body += c;
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
      const path = url.split("?")[0].slice("/_furrow/".length).split("/").filter(Boolean);
      const out = await handle(new Request(`http://local${url}`, { method: req.method, headers, body: body || undefined }), path);
      res.statusCode = out.status;
      res.setHeader("Content-Type", "application/json");
      res.end(await out.text());
    } catch (e) {
      next(e);
    }
  };
}
