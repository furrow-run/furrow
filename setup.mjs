// Installs every part of Furrow: the runner, the SDK and each practice app, then builds the practice apps
// (build-worlds.mjs) so the first browser or PC run doesn't have to.
import { execSync } from "node:child_process";
import { readdirSync, existsSync } from "node:fs";

const dirs = ["runner", "sdk", ...readdirSync("worlds").map((w) => `worlds/${w}`)].filter((d) => existsSync(`${d}/package.json`));
for (const d of dirs) {
  console.log(`\n> ${d}`);
  execSync(existsSync(`${d}/package-lock.json`) ? "npm ci" : "npm install", { cwd: d, stdio: "inherit" });
}
await import("./build-worlds.mjs");
