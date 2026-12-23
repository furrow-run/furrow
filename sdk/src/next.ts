// Next.js (app router): put this in app/%5Ffurrow/[...path]/route.ts
//   (the folder is spelled %5Ffurrow because Next hides folders that start with "_")
//
//   import { furrowRoutes } from "@furrow-run/sdk/next";
//   import { world } from "@/furrow/world";
//   export const { GET, POST, DELETE } = furrowRoutes(world);
import { worldHandler, type CopyStore, type HandlerOptions, type WorldDef } from "./world.ts";
import { defaultStore } from "./stores.ts";

export type FurrowOptions<D> = Partial<HandlerOptions> & { store?: CopyStore<D> };

export function furrowRoutes<D>(def: WorldDef<D>, opts: FurrowOptions<D> = {}) {
  let handle: ReturnType<typeof worldHandler<D>> | null = null;
  const get = () => {
    if (handle) return handle;
    const store = opts.store ?? defaultStore<D>();
    if ("error" in store) return async () => Response.json(store, { status: 500 });
    const secret = opts.secret ?? process.env.FURROW_SECRET;
    if (!secret) throw new Error("Set FURROW_SECRET (npx furrow init writes it to .env.local).");
    const base = (process.env.FURROW_APP_URL ?? "").replace(/\/+$/, "");
    handle = worldHandler(def, store, {
      secret,
      appId: opts.appId ?? process.env.FURROW_APP_ID,
      loginUrl: opts.loginUrl ?? ((id) => `${base}/?furrow_copy=${encodeURIComponent(id)}`),
      newId: opts.newId,
    });
    return handle;
  };
  const route = async (req: Request, ctx: { params: Promise<{ path: string[] }> }) => get()(req, (await ctx.params).path);
  return { GET: route, POST: route, DELETE: route };
}
