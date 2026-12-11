// Builds the runner into plain JavaScript for the npm package (Node won't run TypeScript from node_modules).
// dist/ sits next to src/, so every path the code works out from its own file still fits.
// The package is for plugged-in apps only: Furrow's own test apps, their tasks and Furrow Bench are left out
// (they stay in the repo for Furrow's proof runs, which run from the TypeScript: bin/furrow.mjs).
import { build } from "esbuild";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

// The runner's version is what `furrow --version` prints; the published package must say the same.
const own = JSON.parse(readFileSync(new URL("package.json", import.meta.url), "utf8")).version;
const top = new URL("../package.json", import.meta.url);
if (existsSync(top)) {
  const pkg = JSON.parse(readFileSync(top, "utf8"));
  if (pkg.name === "furrow" && pkg.version !== own) throw new Error(`Versions differ: package.json ${pkg.version}, runner/package.json ${own}.`);
}

// The test apps' task lists and world definitions, swapped for empty ones.
const EMPTY = {
  "index.ts": "export const TASKS = []; export const taskById = () => null;",
  "worlds.ts": "export const WORLD_DEFS = {}; export const PC_ACTIONS = {};",
  "benchmark.ts": "export const BENCHMARK = { id: '', title: '', tasks: [] };",
};
const leaveOutTestApps = {
  name: "leave-out-test-apps",
  setup(b) {
    b.onLoad({ filter: /[\\/]tasks[\\/](index|worlds|benchmark)\.ts$/ }, (args) => ({ contents: EMPTY[args.path.split(/[\\/]/).pop()], loader: "ts" }));
  },
};

// Old chunks from earlier builds would otherwise end up in the package too.
rmSync("dist", { recursive: true, force: true });
const sdk = fileURLToPath(new URL("../sdk/src/", import.meta.url));
await build({
  entryPoints: { furrow: "src/cli-main.ts", api: "src/api.ts" },
  outdir: "dist",
  bundle: true,
  splitting: true,
  format: "esm",
  platform: "node",
  target: "node22",
  outExtension: { ".js": ".mjs" },
  packages: "external",
  alias: { "@furrow/world": `${sdk}world.ts`, "@furrow/client": `${sdk}client.ts` },
  plugins: [leaveOutTestApps],
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  logLevel: "info",
});
