// Ready-made places to keep copies, for app makers who don't want to use their own database.
// memoryStore: in memory (copies vanish on restart; fine for trying it out).
// fileStore: one JSON file per copy in a folder.
// postgresStore: a table in your Postgres, for apps that run on several servers (Vercel, Netlify, Lambda...).
import { mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import type { CopyRow, CopyStore } from "./world.ts";

export function memoryStore<D>(): CopyStore<D> & { size: () => number } {
  const rows = new Map<string, CopyRow<D>>();
  return {
    insert: async (r) => void rows.set(r.id, structuredClone(r)),
    get: async (id) => (rows.has(id) ? structuredClone(rows.get(id)!) : null),
    saveData: async (id, data) => {
      const r = rows.get(id);
      if (r) r.data = structuredClone(data);
    },
    delete: async (id) => rows.delete(id),
    size: () => rows.size,
  };
}

// The store when the app maker didn't pass one. Some hosts run an app on several servers or start a new one at any
// time, so a copy made in one server's memory isn't there for the next request: there it has to be a shared one.
export function defaultStore<D>(): CopyStore<D> | { error: string } {
  const host = process.env.VERCEL && process.env.VERCEL_ENV !== "development" ? "Vercel" : process.env.NETLIFY && !process.env.NETLIFY_DEV ? "Netlify" : process.env.AWS_LAMBDA_FUNCTION_NAME ? "AWS Lambda" : null;
  if (!host) return memoryStore<D>();
  return { error: `This app runs on ${host}, where copies can't be kept in memory. Keep them in your database with postgresStore from @furrow-run/sdk: https://app.furrow.run/setup#hosting` };
}

export function fileStore<D>(dir: string): CopyStore<D> {
  mkdirSync(dir, { recursive: true });
  const file = (id: string) => join(dir, `${id.replace(/[^\w-]/g, "")}.json`);
  return {
    insert: async (r) => writeFileSync(file(r.id), JSON.stringify(r)),
    get: async (id) => (existsSync(file(id)) ? (JSON.parse(readFileSync(file(id), "utf8")) as CopyRow<D>) : null),
    saveData: async (id, data) => {
      if (!existsSync(file(id))) return;
      const r = JSON.parse(readFileSync(file(id), "utf8")) as CopyRow<D>;
      r.data = data;
      writeFileSync(file(id), JSON.stringify(r));
    },
    delete: async (id) => {
      const had = existsSync(file(id));
      rmSync(file(id), { force: true });
      return had;
    },
  };
}

// Runs one SQL query with $1, $2... and answers its rows (a list, or an object with `rows`, like pg's).
export type RunQuery = (text: string, params: any[]) => Promise<any>;

// Copies in your own Postgres, in one table it makes itself (furrow_copies). Give it your driver's query function:
//   pg        postgresStore((q, p) => pool.query(q, p))
//   Neon      postgresStore((q, p) => sql.query(q, p))
//   postgres  postgresStore((q, p) => sql.unsafe(q, p))
export function postgresStore<D>(run: RunQuery): CopyStore<D> {
  const rows = async (text: string, params: any[] = []): Promise<Record<string, any>[]> => {
    const out = await run(text, params);
    return Array.isArray(out) ? out : (out?.rows ?? []);
  };
  const hasTable = async () => Boolean((await rows("select to_regclass('furrow_copies')::text as t"))[0]?.t);
  const makeTable = async () => {
    if (await hasTable()) return;
    try {
      // Text columns, not json: some drivers would turn our json into json a second time.
      await rows(`create table if not exists furrow_copies (
        id text primary key, seed text not null, seed_number text not null, start text not null, data text not null,
        version int not null default 0, created_at timestamptz not null default now())`);
    } catch (e) {
      // Two servers made it at the same moment: one of them fails, and the table is there.
      if (!(await hasTable())) throw e;
    }
  };
  let ready: Promise<void> | null = null;
  const query = async (text: string, params: any[] = []) => {
    ready ??= makeTable().catch((e) => {
      ready = null;
      throw e;
    });
    await ready;
    return rows(text, params);
  };
  return {
    insert: async (r) => {
      // Runs that stopped halfway leave their copies behind.
      await query("delete from furrow_copies where created_at < now() - interval '7 days'");
      await query("insert into furrow_copies (id, seed, seed_number, start, data) values ($1, $2, $3, $4, $5)", [r.id, r.seed, String(r.seedNumber), JSON.stringify(r.start), JSON.stringify(r.data)]);
    },
    get: async (id) => {
      const [r] = await query("select seed, seed_number, start, data, version from furrow_copies where id = $1", [id]);
      return r ? { id, seed: r.seed, seedNumber: Number(r.seed_number), start: JSON.parse(r.start), data: JSON.parse(r.data), version: Number(r.version) } : null;
    },
    saveData: async (id, data, version) => {
      if (version === undefined) return void (await query("update furrow_copies set data = $2, version = version + 1 where id = $1", [id, JSON.stringify(data)]));
      return (await query("update furrow_copies set data = $2, version = version + 1 where id = $1 and version = $3 returning id", [id, JSON.stringify(data), version])).length > 0;
    },
    delete: async (id) => (await query("delete from furrow_copies where id = $1 returning id", [id])).length > 0,
    // Used tickets are kept in the same table.
    useTicket: async (nonce) =>
      (await query("insert into furrow_copies (id, seed, seed_number, start, data) values ($1, '', '', 'null', 'null') on conflict (id) do nothing returning id", [`ticket:${nonce}`])).length > 0,
  };
}
