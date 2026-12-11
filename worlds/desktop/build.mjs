// Builds the program into dist/: main process, preload and screens (one file each), plus the page and styles.
import { build } from "esbuild";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { srcHash } from "../../runner/src/src-hash.mjs";
import { fileURLToPath } from "node:url";

const kit = fileURLToPath(new URL("../../sdk/src/world.ts", import.meta.url));
const common = { bundle: true, logLevel: "warning", alias: { "@furrow/world": kit } };
mkdirSync("dist/ui", { recursive: true });
await build({ ...common, entryPoints: ["src/main.ts"], outfile: "dist/main.js", platform: "node", format: "cjs", external: ["electron"], target: "node20" });
await build({ ...common, entryPoints: ["src/preload.ts"], outfile: "dist/preload.js", platform: "node", format: "cjs", external: ["electron"], target: "node20" });
await build({ ...common, entryPoints: ["src/ui/app.ts"], outfile: "dist/ui/app.js", platform: "browser", format: "iife", target: "chrome120" });
for (const f of ["index.html", "style.css"]) copyFileSync(`src/ui/${f}`, `dist/ui/${f}`);
// The runner rebuilds only when src/ no longer matches this fingerprint.
writeFileSync("dist/.furrow-built", srcHash("src"));
console.log("Built dist/");
