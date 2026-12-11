// Writes a seeded data file: node --import ../../runner/register.mjs seed.mjs <seed> <out.json>
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DESKTOP } from "./src/world.ts";
const [seed = "small", out = ".data/books.json"] = process.argv.slice(2);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(DESKTOP.seeds[seed].make(1)));
console.log(`Wrote ${out} (${seed})`);
