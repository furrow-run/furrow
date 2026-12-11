// Builds every practice app the way the runner uses it, one at a time: the web apps' screens for browser mode
// (.next-runner) and the Windows program for PC mode (dist). Each build gets a stamp with its source's
// fingerprint, so the runner knows it's up to date.
import { execSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { srcHash } from "./runner/src/src-hash.mjs";
import { recordLinks } from "./runner/src/build-links.mjs";

for (const name of readdirSync("worlds")) {
  const d = `worlds/${name}`;
  if (!existsSync(`${d}/package.json`)) continue;
  const pkg = JSON.parse(readFileSync(`${d}/package.json`, "utf8"));
  if (pkg.dependencies?.next) {
    console.log(`\n> building ${d} for browser mode`);
    execSync(`"${process.execPath}" node_modules/next/dist/bin/next build`, {
      cwd: d,
      stdio: "inherit",
      env: { ...process.env, NEXT_DIST_DIR: ".next-runner", NEXT_TELEMETRY_DISABLED: "1" },
    });
    recordLinks(`${d}/.next-runner`);
    writeFileSync(`${d}/.next-runner/.furrow-built`, srcHash(`${d}/src`));
  } else if (existsSync(`${d}/build.mjs`)) {
    console.log(`\n> building ${d} for PC mode`);
    execSync(`"${process.execPath}" build.mjs`, { cwd: d, stdio: "inherit" });
  }
}
