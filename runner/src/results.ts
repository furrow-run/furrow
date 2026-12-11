// Attempt results, saved on the user's computer as plain JSON files (one per attempt).
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { AttemptRecord } from "./engine.ts";

export function saveAttempt(dir: string, rec: AttemptRecord) {
  mkdirSync(join(dir, "attempts"), { recursive: true });
  writeFileSync(join(dir, "attempts", `${rec.id}.json`), JSON.stringify(rec, null, 2));
}

export function loadAttempts(dir: string): AttemptRecord[] {
  const d = join(dir, "attempts");
  if (!existsSync(d)) return [];
  return readdirSync(d)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(readFileSync(join(d, f), "utf8")) as AttemptRecord);
}
