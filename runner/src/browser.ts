// Browser mode: instead of the app's actions, the agent gets a real browser on its copy of the app (headless
// Chromium through Playwright, on the user's computer) and tools to look, click, type, choose, press, scroll
// and go to a page. Every step returns the page's text, its numbered controls, and a screenshot; screenshots are
// saved for the replay.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { chromium, type Browser, type Page } from "playwright";
import type { Tool } from "./mcp.ts";
import type { Toolset } from "./engine.ts";

const VIEW = { width: 1280, height: 900 };
const MAX_TEXT = 6000;

let shared: Promise<Browser> | null = null;
// The first browser run on a computer without Playwright's Chromium fetches it once, then tries again.
async function launch(): Promise<Browser> {
  try {
    return await chromium.launch({ headless: true });
  } catch (e) {
    if (!/Executable doesn't exist|playwright install/i.test(String(e))) throw e;
    console.log("Getting a browser for browser mode (one time)...");
    const cli = join(createRequire(import.meta.url).resolve("playwright/package.json"), "..", "cli.js");
    const r = spawnSync(process.execPath, [cli, "install", "chromium"], { stdio: "inherit" });
    if (r.status !== 0) throw new Error("Couldn't get the browser. Run: npx playwright install chromium");
    return chromium.launch({ headless: true });
  }
}
const browser = () => (shared ??= launch());

export async function closeBrowser() {
  if (shared) await (await shared).close().catch(() => {});
  shared = null;
}

const el = { type: "integer", description: "The control's number from the last look" };

export const BROWSER_TOOLS: Tool[] = [
  { name: "look", description: "See the page: its address, text, numbered controls (buttons, links, fields) and a screenshot.", inputSchema: { type: "object", properties: {} } },
  { name: "click", description: "Click a control by its number.", inputSchema: { type: "object", properties: { element: el }, required: ["element"] } },
  { name: "type", description: "Replace a field's text with this text.", inputSchema: { type: "object", properties: { element: el, text: { type: "string" } }, required: ["element", "text"] } },
  { name: "choose", description: "Pick an option in a dropdown, by its visible text or value.", inputSchema: { type: "object", properties: { element: el, option: { type: "string" } }, required: ["element", "option"] } },
  { name: "press", description: "Press a key, like Enter or Tab.", inputSchema: { type: "object", properties: { key: { type: "string" } }, required: ["key"] } },
  { name: "scroll", description: "Scroll the page up or down.", inputSchema: { type: "object", properties: { direction: { type: "string", enum: ["up", "down"] } }, required: ["direction"] } },
  { name: "go_to", description: "Open a page of this app by its path, like /customers.", inputSchema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] } },
];

// Numbers every visible control and describes it by role and name.
async function snapshot(page: Page): Promise<{ text: string; controls: string[] }> {
  return page.evaluate((max) => {
    const sel = "a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=link]";
    const out: string[] = [];
    let n = 0;
    document.querySelectorAll("[data-fref]").forEach((e) => e.removeAttribute("data-fref"));
    for (const e of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height || getComputedStyle(e).visibility === "hidden") continue;
      n++;
      e.setAttribute("data-fref", String(n));
      const tag = e.tagName.toLowerCase();
      const role = e.getAttribute("role") || (tag === "a" ? "link" : tag === "select" ? "dropdown" : tag === "textarea" ? "field" : tag === "input" ? ((e as HTMLInputElement).type === "checkbox" ? "checkbox" : "field") : "button");
      const label = (e.getAttribute("aria-label") || (e as HTMLInputElement).labels?.[0]?.innerText || e.innerText || e.getAttribute("placeholder") || e.getAttribute("name") || "").trim().replace(/\s+/g, " ").slice(0, 80);
      let extra = "";
      if (tag === "input" || tag === "textarea") extra = (e as HTMLInputElement).type === "checkbox" ? ((e as HTMLInputElement).checked ? " [checked]" : " [unchecked]") : ` = "${(e as HTMLInputElement).value.slice(0, 60)}"`;
      if (tag === "select") {
        const s = e as HTMLSelectElement;
        extra = ` = "${s.selectedOptions[0]?.text ?? ""}" (options: ${Array.from(s.options).map((o) => o.text).slice(0, 30).join(" | ")})`;
      }
      out.push(`[${n}] ${role} "${label}"${extra}`);
    }
    return { text: document.body.innerText.replace(/\n{3,}/g, "\n\n").slice(0, max), controls: out };
  }, MAX_TEXT);
}

export function browserToolset(opts: { screensDir?: string }) {
  return async ({ loginUrl, attemptId }: { loginUrl: string; attemptId: string }): Promise<Toolset> => {
    const context = await (await browser()).newContext({ viewport: VIEW });
    const page = await context.newPage();
    await page.goto(loginUrl, { waitUntil: "load" });
    const origin = new URL(page.url()).origin;
    let shot = 0;
    const dir = opts.screensDir ? join(opts.screensDir, attemptId) : null;
    if (dir) mkdirSync(dir, { recursive: true });

    // In-app links and form posts change the page after the click returns: give the request time to start, then
    // wait until the network is quiet and the page hasn't changed for a moment.
    const settle = async () => {
      await page.waitForTimeout(150);
      await page.waitForLoadState("load", { timeout: 10_000 }).catch(() => {});
      await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});
      let last = "";
      for (let i = 0; i < 20; i++) {
        const now = `${page.url()}|${await page.evaluate(() => document.body.innerText.length).catch(() => 0)}`;
        if (now === last) break;
        last = now;
        await page.waitForTimeout(100);
      }
    };

    // What every step returns: where we are, the page's text, the controls, and a screenshot.
    const view = async (note: string) => {
      await settle();
      const s = await snapshot(page);
      const png = await page.screenshot({ type: "png" });
      let file: string | null = null;
      if (dir) {
        file = join(dir, `${String(++shot).padStart(3, "0")}.png`);
        writeFileSync(file, png);
      }
      const path = page.url().replace(origin, "") || "/";
      return {
        text: `${note}\nPage: ${path}\n\n${s.text}\n\nControls:\n${s.controls.join("\n")}`,
        image: { data: png.toString("base64"), mimeType: "image/png" },
        record: { path, note, screenshot: file },
      };
    };

    const at = (n: unknown) => {
      if (!Number.isInteger(n)) throw new Error("Give the control's number from the last look.");
      return page.locator(`[data-fref="${n}"]`);
    };

    return {
      tools: () => BROWSER_TOOLS,
      call: async (name, args) => {
        try {
          switch (name) {
            case "look":
              return await view("Looked.");
            case "click":
              await at(args.element).click({ timeout: 5_000 });
              return await view(`Clicked ${args.element}.`);
            case "type":
              await at(args.element).fill(String(args.text ?? ""), { timeout: 5_000 });
              return await view(`Typed into ${args.element}.`);
            case "choose": {
              const opt = String(args.option ?? "");
              const loc = at(args.element);
              await loc.selectOption({ label: opt }, { timeout: 3_000 }).catch(() => loc.selectOption(opt, { timeout: 3_000 }));
              return await view(`Chose "${opt}" in ${args.element}.`);
            }
            case "press":
              await page.keyboard.press(String(args.key ?? "Enter"));
              return await view(`Pressed ${args.key}.`);
            case "scroll":
              await page.mouse.wheel(0, args.direction === "up" ? -700 : 700);
              return await view(`Scrolled ${args.direction}.`);
            case "go_to": {
              const path = String(args.path ?? "/");
              if (!path.startsWith("/") || path.startsWith("//")) throw new Error("Give a path in this app, starting with /.");
              await page.goto(`${origin}${path}`, { waitUntil: "load" });
              return await view(`Opened ${path}.`);
            }
            default:
              return { text: `Unknown tool "${name}".`, isError: true };
          }
        } catch (e) {
          const v = await view(`That didn't work: ${(e as Error).message.split("\n")[0]}`).catch(() => null);
          return v ? { ...v, isError: true } : { text: (e as Error).message, isError: true };
        }
      },
      close: () => context.close(),
    };
  };
}
