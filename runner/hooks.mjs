// Lets Node run Furrow's TypeScript straight from the folders: "@furrow/world" and "@furrow/client" → sdk/src,
// and relative imports without an extension get ".ts" (the worlds' code is written for Next, which allows that).
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const SDK = new URL("../sdk/src/", import.meta.url);

function tsFile(url) {
  const p = fileURLToPath(url);
  for (const cand of [`${p}.ts`, `${p}.tsx`, `${p}/index.ts`]) if (existsSync(cand)) return pathToFileURL(cand).href;
  return null;
}

export async function resolve(specifier, context, next) {
  if (specifier === "@furrow/world" || specifier === "@furrow/client") return { url: new URL(`${specifier.slice(8)}.ts`, SDK).href, shortCircuit: true };
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && !/\.[a-z]+$/i.test(specifier) && context.parentURL && !context.parentURL.includes("node_modules")) {
    const hit = tsFile(new URL(specifier, context.parentURL));
    if (hit) return { url: hit, shortCircuit: true };
  }
  return next(specifier, context);
}
