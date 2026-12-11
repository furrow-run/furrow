// A fingerprint of a world's source folder, written next to its build. A build counts as up to date when the
// fingerprint still matches. File dates can't be used: npm gives every file a new date when it installs.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function srcHash(dir) {
  const h = createHash("sha256");
  const walk = (d, rel) => {
    for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p, `${rel}${e.name}/`);
      else h.update(`${rel}${e.name}\0`).update(readFileSync(p));
    }
  };
  walk(dir, "");
  return h.digest("hex");
}
