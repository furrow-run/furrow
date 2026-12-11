import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const SRC = new URL("../src/", import.meta.url);
const KIT = new URL("../../../sdk/src/world.ts", import.meta.url);

function tsFile(url) {
  const p = fileURLToPath(url);
  for (const cand of [p, `${p}.ts`, `${p}.tsx`, `${p}/index.ts`]) if (existsSync(cand) && /\.(ts|tsx|js|mjs)$/.test(cand)) return pathToFileURL(cand).href;
  return null;
}

export async function resolve(specifier, context, next) {
  if (specifier === "@furrow/world") return { url: KIT.href, shortCircuit: true };
  if (specifier.startsWith("@/")) {
    const hit = tsFile(new URL(specifier.slice(2), SRC));
    if (hit) return { url: hit, shortCircuit: true };
  }
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && !/\.[a-z]+$/.test(specifier)) {
    const hit = tsFile(new URL(specifier, context.parentURL));
    if (hit) return { url: hit, shortCircuit: true };
  }
  if (/^next\/[a-z-]+$/.test(specifier)) return next(`${specifier}.js`, context);
  return next(specifier, context);
}
