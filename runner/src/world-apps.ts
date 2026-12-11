// Furrow's own worlds as real apps (with their screens), for browser mode. Tools mode doesn't need this: it
// serves the worlds inside the runner. The app is built once (if it isn't yet), then started on a free port with
// its own secret and a throwaway database.
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { closeSync, existsSync, mkdtempSync, openSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { srcHash } from "./src-hash.mjs";
import { recordLinks, restoreLinks } from "./build-links.mjs";

const WORLDS_DIR = fileURLToPath(new URL("../../worlds/", import.meta.url));
const DIST = ".next-runner";

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const s = createServer();
    s.listen(0, "127.0.0.1", () => {
      const port = (s.address() as { port: number }).port;
      s.close(() => resolve(port));
    });
    s.on("error", reject);
  });

// Builds the world's app once, and again whenever its src/ changed since (a stamp file with the source's
// fingerprint marks a finished build).
// Several runners or test files may start the same world at once: a lock file lets one build while the others
// wait, then they all use that build.
async function buildIfStale(name: string, dir: string, next: string, env: NodeJS.ProcessEnv, log: (s: string) => void) {
  const stamp = join(dir, DIST, ".furrow-built");
  const lock = join(dir, `${DIST}.lock`);
  const stale = () => !existsSync(join(dir, DIST, "BUILD_ID")) || !existsSync(stamp) || readFileSync(stamp, "utf8").trim() !== srcHash(join(dir, "src"));
  const until = Date.now() + 10 * 60_000;
  while (stale()) {
    let fd: number;
    try {
      fd = openSync(lock, "wx");
    } catch {
      // Someone else is building. A lock older than 10 minutes was left by a killed build.
      if (existsSync(lock) && Date.now() - statSync(lock).mtimeMs > 10 * 60_000) rmSync(lock, { force: true });
      if (Date.now() > until) throw new Error(`Waited too long for ${name} to build.`);
      await new Promise((r) => setTimeout(r, 1000));
      continue;
    }
    try {
      if (!stale()) return;
      log(`Building ${name} for browser mode...`);
      const b = spawnSync(process.execPath, [next, "build"], { cwd: dir, env, encoding: "utf8" });
      if (b.status !== 0) throw new Error(`Couldn't build ${name}:\n${(b.stdout + b.stderr).slice(-2000)}`);
      recordLinks(join(dir, DIST));
      writeFileSync(stamp, srcHash(join(dir, "src")));
    } finally {
      closeSync(fd);
      rmSync(lock, { force: true });
    }
  }
}

export type WorldApp = { url: string; secret: string; stop: () => Promise<void> };

export async function startWorldApp(name: string, log: (s: string) => void = () => {}): Promise<WorldApp> {
  const dir = join(WORLDS_DIR, name);
  if (!existsSync(join(dir, "package.json"))) throw new Error(`World ${name} has no app for browser mode.`);
  // The app's own Next.js, installed in its folder (npm run setup).
  const next = createRequire(join(dir, "package.json")).resolve("next/dist/bin/next");
  const env = { ...process.env, NEXT_DIST_DIR: DIST, NEXT_TELEMETRY_DISABLED: "1" };
  await buildIfStale(name, dir, next, env, log);
  restoreLinks(dir, join(dir, DIST));
  const port = await freePort();
  const secret = randomUUID();
  const dataDir = mkdtempSync(join(tmpdir(), `furrow-${name}-`));
  const child: ChildProcess = spawn(process.execPath, [next, "start", "-p", String(port), "-H", "127.0.0.1"], {
    cwd: dir,
    env: { ...env, PORT: String(port), FURROW_WORLD_SECRET: secret, DATA_DIR: dataDir, WORLD_URL: `http://127.0.0.1:${port}` },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let out = "";
  child.stdout?.on("data", (d) => (out += d));
  child.stderr?.on("data", (d) => (out += d));
  const url = `http://127.0.0.1:${port}`;
  const until = Date.now() + 60_000;
  while (Date.now() < until) {
    if (await fetch(`${url}/_furrow/info`).then((r) => r.ok, () => false)) {
      return {
        url,
        secret,
        stop: async () => {
          const exited = new Promise((r) => child.once("exit", r));
          if (process.platform === "win32" && child.pid) spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"], { stdio: "ignore", windowsHide: true });
          else child.kill();
          await Promise.race([exited, new Promise((r) => setTimeout(r, 5000))]);
          rmSync(dataDir, { recursive: true, force: true });
        },
      };
    }
    if (child.exitCode !== null) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  child.kill();
  throw new Error(`${name} didn't start:\n${out.slice(-2000)}`);
}
