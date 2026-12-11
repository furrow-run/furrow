import type { CopyRow, CopyStore } from "@furrow/world";
import type { Helpdesk } from "../world";

// Copies live in a local PGlite database (a Postgres in a file), one row per copy: its starting data and
// its current data. Making or resetting a copy is one row write. DATA_DIR overrides the folder (tests).

type PG = { query: <T>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }>; exec: (sql: string) => Promise<unknown> };

const g = globalThis as unknown as { __helpdeskDb?: Promise<PG> };

async function connect(): Promise<PG> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { mkdirSync } = await import("node:fs");
  const dir = process.env.DATA_DIR || "./.data";
  mkdirSync(dir, { recursive: true });
  const db = new PGlite(`${dir}/pglite`) as unknown as PG;
  await db.exec(`
    create table if not exists copies (
      id text primary key,
      seed text not null,
      seed_number integer not null,
      start jsonb not null,
      data jsonb not null,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    );
  `);
  return db;
}

export function db(): Promise<PG> {
  if (!g.__helpdeskDb) {
    g.__helpdeskDb = connect().catch((e) => {
      g.__helpdeskDb = undefined;
      throw e;
    });
  }
  return g.__helpdeskDb;
}

type Row = { id: string; seed: string; seed_number: number; start: Helpdesk; data: Helpdesk };

export const store: CopyStore<Helpdesk> = {
  async insert(row: CopyRow<Helpdesk>) {
    await (await db()).query("insert into copies (id, seed, seed_number, start, data) values ($1, $2, $3, $4, $5)", [
      row.id,
      row.seed,
      row.seedNumber,
      JSON.stringify(row.start),
      JSON.stringify(row.data),
    ]);
  },
  async get(id: string) {
    const { rows } = await (await db()).query<Row>("select id, seed, seed_number, start, data from copies where id = $1", [id]);
    const r = rows[0];
    return r ? { id: r.id, seed: r.seed, seedNumber: r.seed_number, start: r.start, data: r.data } : null;
  },
  async saveData(id: string, data: Helpdesk) {
    await (await db()).query("update copies set data = $2, updated_at = now() where id = $1", [id, JSON.stringify(data)]);
  },
  async delete(id: string) {
    const { rows } = await (await db()).query<{ id: string }>("delete from copies where id = $1 returning id", [id]);
    return rows.length > 0;
  },
};
