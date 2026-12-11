// PC mode (phase 15): worlds that are Windows programs, run inside Windows Sandbox on the user's own PC.
// Each copy is a fresh sandbox (a sandbox always starts clean), so reset = close it and open a new one with the
// starting data. Windows runs one sandbox at a time, so PC attempts run one by one.
// Inside the sandbox, Furrow's helper (pc/helper.ps1) starts the program, takes screenshots, clicks and types with
// the real mouse and keyboard, and reads the program's data file for grading. The runner talks to it through
// files in a shared folder (the sandbox has no network).
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { worldHandler, type CopyRow, type CopyStore, type WorldDef } from "../../sdk/src/world.ts";
import type { Tool } from "./mcp.ts";
import type { Toolset } from "./engine.ts";
import { srcHash } from "./src-hash.mjs";

const HELPER = fileURLToPath(new URL("../pc/helper.ps1", import.meta.url));
const WORLDS_DIR = fileURLToPath(new URL("../../worlds/", import.meta.url));
const WSB = join(process.env.LOCALAPPDATA ?? "", "Microsoft", "WindowsApps", "wsb.exe");

// The PC worlds and their program folders (mapped read-only into the sandbox as C:\furrow\app).
export const PC_WORLDS: Record<string, string> = { desktop: join(WORLDS_DIR, "desktop") };
export const isPcWorld = (name: string) => name in PC_WORLDS;

// Can this PC run sandboxes? If not, says how to turn it on. (wsb.exe is an app alias, which a plain file check
// can't see, so it's run once.)
let wsbWorks: boolean | null = null;
export function sandboxCheck(): { ok: true } | { ok: false; why: string } {
  if (process.platform !== "win32") return { ok: false, why: "PC tasks need Windows 10 or 11 Pro (Windows Sandbox). This computer isn't Windows." };
  wsbWorks ??= spawnSync(WSB, ["--version"], { encoding: "utf8", windowsHide: true, timeout: 30_000 }).status === 0;
  if (!wsbWorks)
    return {
      ok: false,
      why: "PC tasks need Windows Sandbox. Turn it on: Start → \"Turn Windows features on or off\" → tick \"Windows Sandbox\" → OK, then restart. (Windows 10/11 Pro, Enterprise or Education.)",
    };
  return { ok: true };
}

function wsb(args: string[]): string {
  const r = spawnSync(WSB, [...args, "--raw"], { encoding: "utf8", windowsHide: true, timeout: 120_000 });
  if (r.status !== 0) throw new Error(`Windows Sandbox: ${(r.stdout + r.stderr).trim() || `wsb ${args[0]} failed`}`);
  return r.stdout;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Sandboxes this runner opened: closed if the runner exits without closing them (Ctrl+C, a crash).
const LIVE = new Set<string>();
process.once("exit", () => {
  for (const id of LIVE) spawnSync(WSB, ["stop", "--id", id], { windowsHide: true, timeout: 30_000 });
});

// One at a time: the next sandbox opens only after the last one is closed.
let line: Promise<unknown> = Promise.resolve();

export type Control = { role: string; name: string; value?: string; x: number; y: number; w: number; h: number };

export class Sandbox {
  readonly dir: string;
  id = "";
  openMs = 0;
  size = { width: 0, height: 0 };
  private n = 0;
  private release: () => void = () => {};

  private constructor(dir: string) {
    this.dir = dir;
  }

  // Opens a fresh sandbox running the world's program on this data. Waits its turn behind any open sandbox.
  static async open(world: string, data: unknown, log: (s: string) => void = () => {}): Promise<Sandbox> {
    const check = sandboxCheck();
    if (!check.ok) throw new Error(check.why);
    const app = PC_WORLDS[world];
    const built = join(app, "dist", "main.js");
    const stamp = join(app, "dist", ".furrow-built");
    if (!existsSync(built) || !existsSync(stamp) || readFileSync(stamp, "utf8").trim() !== srcHash(join(app, "src"))) {
      log(`Building ${world}...`);
      const b = spawnSync(process.execPath, ["build.mjs"], { cwd: app, encoding: "utf8" });
      if (b.status !== 0) throw new Error(`Couldn't build ${world}:\n${b.stdout}${b.stderr}`);
    }
    // The program runs on Electron inside the sandbox. Installed from npm, Furrow fetches it the first time (~100 MB).
    if (!existsSync(join(app, "node_modules", "electron", "dist", "electron.exe"))) {
      log(`Getting ${world} ready (one time, about 100 MB)...`);
      const npm = spawnSync("npm", ["install", "--no-save", "--no-audit", "--no-fund", "electron@39"], { cwd: app, encoding: "utf8", shell: true, windowsHide: true });
      if (npm.status !== 0) throw new Error(`Couldn't get Electron for ${world}:\n${npm.stdout}${npm.stderr}`);
    }
    let release!: () => void;
    const mine = new Promise<void>((r) => (release = r));
    const before = line;
    line = before.then(() => mine);
    await before;
    const sb = new Sandbox(mkdtempSync(join(tmpdir(), "furrow-pc-")));
    sb.release = release;
    try {
      await sb.start(app, data, log);
    } catch (e) {
      await sb.close();
      throw e;
    }
    return sb;
  }

  private async start(app: string, data: unknown, log: (s: string) => void) {
    const t0 = Date.now();
    writeFileSync(join(this.dir, "cmd.txt"), "0 {}\nend\n");
    mkdirSync(join(this.dir, "res"));
    writeFileSync(join(this.dir, "books.json"), JSON.stringify(data));
    copyFileSync(HELPER, join(this.dir, "helper.ps1"));
    const config = `<Configuration>
  <Networking>Disable</Networking>
  <vGPU>Disable</vGPU>
  <AudioInput>Disable</AudioInput>
  <VideoInput>Disable</VideoInput>
  <ClipboardRedirection>Disable</ClipboardRedirection>
  <PrinterRedirection>Disable</PrinterRedirection>
  <MappedFolders>
    <MappedFolder><HostFolder>${esc(app)}</HostFolder><SandboxFolder>C:\\furrow\\app</SandboxFolder><ReadOnly>true</ReadOnly></MappedFolder>
    <MappedFolder><HostFolder>${esc(this.dir)}</HostFolder><SandboxFolder>C:\\furrow\\x</SandboxFolder><ReadOnly>false</ReadOnly></MappedFolder>
  </MappedFolders>
  <LogonCommand><Command>powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File C:\\furrow\\x\\helper.ps1</Command></LogonCommand>
</Configuration>`;
    if (/"Id"/.test(wsb(["list"]))) throw new Error("Another Windows Sandbox is already open. Close it, then run again (Windows runs one at a time).");
    log("Opening Windows Sandbox (one at a time)...");
    const out = wsb(["start", "-c", config]);
    this.id = (/"Id"\s*:\s*"([^"]+)"/i.exec(out) ?? /([0-9a-f]{8}-[0-9a-f-]{27})/i.exec(out))?.[1] ?? "";
    if (!this.id) throw new Error(`Windows Sandbox didn't say which sandbox it started: ${out}`);
    LIVE.add(this.id);
    // The window logs on to the sandbox's desktop; the helper starts then.
    spawn(WSB, ["connect", "--id", this.id], { detached: true, stdio: "ignore", windowsHide: false }).unref();
    const until = Date.now() + 8 * 60_000;
    while (Date.now() < until) {
      if (existsSync(join(this.dir, "failed.txt"))) throw new Error(`The PC world didn't start: ${readFileSync(join(this.dir, "failed.txt"), "utf8")}`);
      const ready = join(this.dir, "ready.json");
      if (existsSync(ready)) {
        const r = JSON.parse(readFileSync(ready, "utf8").replace(/^\uFEFF/, ""));
        this.size = { width: r.width, height: r.height };
        this.openMs = Date.now() - t0;
        log(`Sandbox ready in ${(this.openMs / 1000).toFixed(1)} s (${r.width}x${r.height}).`);
        return;
      }
      await sleep(500);
    }
    throw new Error("Windows Sandbox didn't get ready in 8 minutes.");
  }

  // One request to the helper; resolves with its answer. Requests wait for each other (one request file).
  private queue: Promise<unknown> = Promise.resolve();
  ask(op: string, args: Record<string, unknown> = {}, timeoutMs = 30_000): Promise<any> {
    const next = this.queue.then(() => this.send(op, args, timeoutMs));
    this.queue = next.catch(() => {});
    return next;
  }

  private async send(op: string, args: Record<string, unknown>, timeoutMs: number): Promise<any> {
    const n = this.n + 1;
    const id = String(n).padStart(6, "0");
    // One request file, rewritten in place; the helper acts once it sees the next number and the "end" line.
    // The sandbox may be reading it this instant (Windows then says it's busy): try again for a moment.
    for (let i = 0; ; i++) {
      try {
        writeFileSync(join(this.dir, "cmd.txt"), `${n} ${JSON.stringify({ op, ...args })}\nend\n`);
        break;
      } catch (e) {
        if (i > 200 || !["EBUSY", "EPERM", "EACCES"].includes((e as NodeJS.ErrnoException).code ?? "")) throw e;
        await sleep(10);
      }
    }
    this.n = n;
    const res = join(this.dir, "res", `${id}.json`);
    const until = Date.now() + timeoutMs;
    while (Date.now() < until) {
      if (existsSync(res)) {
        let out: any;
        try {
          out = JSON.parse(readFileSync(res, "utf8").replace(/^\uFEFF/, ""));
        } catch {
          await sleep(20);
          continue;
        }
        if (!out.ok) throw new Error(out.error ?? `${op} failed`);
        if (op === "shot") {
          out.png = readFileSync(join(this.dir, "res", `${id}.png`));
          out.controls = JSON.parse(readFileSync(join(this.dir, "res", `${id}.controls.json`), "utf8").replace(/^﻿/, "") || "[]") as Control[];
        }
        if (op === "data") out.data = JSON.parse(readFileSync(join(this.dir, "res", `${id}.data.json`), "utf8").replace(/^\uFEFF/, ""));
        for (const f of readdirSync(join(this.dir, "res")).filter((f) => f.startsWith(id))) rmSync(join(this.dir, "res", f), { force: true });
        return out;
      }
      await sleep(25);
    }
    throw new Error(`The sandbox didn't answer (${op}).`);
  }

  data = async () => (await this.ask("data")).data;

  async close() {
    if (this.id) {
      try {
        LIVE.delete(this.id);
        wsb(["stop", "--id", this.id]);
      } catch {
        // Already gone.
      }
      this.id = "";
    }
    // Windows needs a moment before the next sandbox can start.
    await sleep(1500);
    rmSync(this.dir, { recursive: true, force: true });
    this.release();
  }
}

/* ---------------- The PC world, served like any other world ---------------- */

// Open sandboxes by copy id, so the toolset can find the copy's screen.
const OPEN = new Map<string, Sandbox>();
export const sandboxFor = (copyId: string) => OPEN.get(copyId);
// Start and reset times (written down for the plan's done-check).
export const TIMINGS: { copyId: string; kind: "start" | "reset"; ms: number }[] = [];

export async function servePcWorld(def: WorldDef<any>, opts: { secret?: string; log?: (s: string) => void } = {}) {
  const secret = opts.secret ?? globalThis.crypto.randomUUID();
  const rows = new Map<string, Omit<CopyRow<any>, "data">>();
  const store: CopyStore<any> = {
    insert: async (r) => {
      const sb = await Sandbox.open(def.name, r.data, opts.log);
      TIMINGS.push({ copyId: r.id, kind: "start", ms: sb.openMs });
      OPEN.set(r.id, sb);
      rows.set(r.id, { id: r.id, seed: r.seed, seedNumber: r.seedNumber, start: r.start });
    },
    get: async (id) => {
      const row = rows.get(id);
      const sb = OPEN.get(id);
      return row && sb ? { ...structuredClone(row), data: await sb.data() } : null;
    },
    // Writing data = reset (or a setup step): close the sandbox and open a fresh one on that data.
    saveData: async (id, data) => {
      const t = Date.now();
      await OPEN.get(id)?.close();
      const sb = await Sandbox.open(def.name, data, opts.log);
      OPEN.set(id, sb);
      TIMINGS.push({ copyId: id, kind: "reset", ms: Date.now() - t });
    },
    delete: async (id) => {
      const sb = OPEN.get(id);
      OPEN.delete(id);
      rows.delete(id);
      await sb?.close();
      return Boolean(sb);
    },
  };
  const handle = worldHandler(def, store, { secret, loginUrl: (id) => `pc://${id}` });
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const c of req) body += c;
    const out = await handle(
      new Request(`http://local${req.url}`, { method: req.method, headers: req.headers as Record<string, string>, body: body || undefined }),
      (req.url ?? "").replace(/^\/_furrow\//, "").split("?")[0].split("/"),
    );
    res.writeHead(out.status, { "content-type": "application/json" });
    res.end(await out.text());
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as { port: number }).port;
  return {
    url: `http://127.0.0.1:${port}`,
    secret,
    // A copy waits for its turn and a fresh sandbox.
    copyTimeoutMs: 15 * 60_000,
    close: async () => {
      for (const id of [...OPEN.keys()].filter((k) => rows.has(k))) await store.delete(id);
      await new Promise<void>((r) => server.close(() => r()));
    },
  };
}

/* ---------------- Computer-use tools ---------------- */

const xy = { x: { type: "integer", description: "Pixels from the left of the screenshot" }, y: { type: "integer", description: "Pixels from the top" } };

export const PC_TOOLS: Tool[] = [
  { name: "screenshot", description: "See the screen: a screenshot, plus the program's controls with where they are (x, y = their middle).", inputSchema: { type: "object", properties: {} } },
  { name: "click", description: "Click at a point on the screen (left button; right: true for the right button).", inputSchema: { type: "object", properties: { ...xy, right: { type: "boolean" } }, required: ["x", "y"] } },
  { name: "double_click", description: "Double-click at a point on the screen.", inputSchema: { type: "object", properties: xy, required: ["x", "y"] } },
  { name: "type", description: "Type text with the keyboard, into whatever has focus (click a field first).", inputSchema: { type: "object", properties: { text: { type: "string" } }, required: ["text"] } },
  { name: "key", description: "Press a key or a combination, like enter, tab, escape, backspace, ctrl+a.", inputSchema: { type: "object", properties: { key: { type: "string" } }, required: ["key"] } },
  { name: "scroll", description: "Scroll at a point on the screen.", inputSchema: { type: "object", properties: { ...xy, direction: { type: "string", enum: ["up", "down"] }, amount: { type: "integer", description: "Wheel clicks, default 5" } }, required: ["x", "y", "direction"] } },
];

export function pcToolset(opts: { screensDir?: string }) {
  return async ({ loginUrl, attemptId }: { loginUrl: string; attemptId: string }): Promise<Toolset> => {
    const copyId = loginUrl.replace(/^pc:\/\//, "");
    const sb = sandboxFor(copyId);
    if (!sb) throw new Error("That PC copy isn't open.");
    let shot = 0;
    const dir = opts.screensDir ? join(opts.screensDir, attemptId) : null;
    if (dir) mkdirSync(dir, { recursive: true });
    const int = (v: unknown, what: string) => {
      if (!Number.isInteger(v)) throw new Error(`Give ${what} as a whole number of pixels.`);
      return v as number;
    };

    // Every step returns a fresh screenshot and the controls on screen.
    const view = async (note: string) => {
      await sleep(250);
      const s = await sb.ask("shot");
      let file: string | null = null;
      if (dir) {
        file = join(dir, `${String(++shot).padStart(3, "0")}.png`);
        writeFileSync(file, s.png);
      }
      const controls = (s.controls as Control[]).map((c) => `${c.role} "${c.name}"${c.value !== undefined ? ` = "${String(c.value).slice(0, 60)}"` : ""} at (${c.x}, ${c.y})`);
      return {
        text: `${note}\nScreen: ${s.width}x${s.height}\n\nControls:\n${controls.join("\n")}`,
        image: { data: (s.png as Buffer).toString("base64"), mimeType: "image/png" },
        record: { note, screenshot: file },
      };
    };

    return {
      tools: () => PC_TOOLS,
      call: async (name, args) => {
        try {
          switch (name) {
            case "screenshot":
              return await view("Took a screenshot.");
            case "click":
              await sb.ask("click", { x: int(args.x, "x"), y: int(args.y, "y"), right: Boolean(args.right) });
              return await view(`Clicked at (${args.x}, ${args.y}).`);
            case "double_click":
              await sb.ask("click", { x: int(args.x, "x"), y: int(args.y, "y"), times: 2 });
              return await view(`Double-clicked at (${args.x}, ${args.y}).`);
            case "type":
              await sb.ask("type", { text: String(args.text ?? "") });
              return await view("Typed.");
            case "key":
              await sb.ask("key", { key: String(args.key ?? "") });
              return await view(`Pressed ${args.key}.`);
            case "scroll": {
              const n = Number.isInteger(args.amount) ? (args.amount as number) : 5;
              await sb.ask("scroll", { x: int(args.x, "x"), y: int(args.y, "y"), clicks: args.direction === "up" ? n : -n });
              return await view(`Scrolled ${args.direction}.`);
            }
            default:
              return { text: `No tool ${name}.`, isError: true };
          }
        } catch (e) {
          return { text: (e as Error).message, isError: true };
        }
      },
    };
  };
}
