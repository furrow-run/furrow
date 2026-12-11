// Ready-made places to keep copies, for app makers who don't want to use their own database.
// memoryStore: in memory (copies vanish on restart; fine for trying it out).
// fileStore: one JSON file per copy in a folder.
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
