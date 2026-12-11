// The program's main process. Usage: electron . --data <books.json> [--port 47800]
// It loads the books from the data file, runs every change through the same action code as Ledgerly, and writes
// the file again after each change. A small local server (127.0.0.1 only, inside the sandbox) lets Furrow's helper
// ask where the controls are on screen, so test agents can find them like a person reading the screen would.
import { app, BrowserWindow, ipcMain, screen } from "electron";
import { createServer } from "node:http";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runAction } from "@furrow/world";
import { DESKTOP, DESKTOP_ACTIONS, type Ledger } from "./world";

const arg = (name: string, d = "") => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const DATA = arg("data", join(process.cwd(), ".data", "books.json"));
const PORT = Number(arg("port", "47800"));

let books: Ledger = JSON.parse(readFileSync(DATA, "utf8"));
const save = () => {
  writeFileSync(`${DATA}.tmp`, JSON.stringify(books));
  renameSync(`${DATA}.tmp`, DATA);
};

ipcMain.handle("data", () => books);
ipcMain.handle("act", (_e, name: string, input: unknown) => {
  const action = DESKTOP_ACTIONS.includes(name) ? DESKTOP.actions.find((a) => a.name === name) : undefined;
  if (!action) return { ok: false, error: `The program can't do ${name}.` };
  const copy = structuredClone(books);
  const res = runAction(DESKTOP, copy, name, input);
  if (res.ok && !action.readOnly) {
    books = copy;
    save();
  }
  return res;
});

app.commandLine.appendSwitch("disable-gpu");
app.commandLine.appendSwitch("force-device-scale-factor", "1");

let win: BrowserWindow | null = null;

app.whenReady().then(() => {
  win = new BrowserWindow({
    title: `Ledgerly Desktop · ${books.company.name}`,
    width: 1280,
    height: 860,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: "#f3f1ec",
    webPreferences: { preload: join(__dirname, "preload.js"), contextIsolation: true, sandbox: false },
  });
  win.removeMenu();
  win.loadFile(join(__dirname, "ui", "index.html"));
  win.once("ready-to-show", () => {
    win!.maximize();
    win!.show();
    win!.focus();
    // --shot <file.png>: save a picture of the window and quit (for checking the screens without a sandbox).
    const shot = arg("shot");
    if (shot) setTimeout(async () => {
      writeFileSync(shot, (await win!.webContents.capturePage()).toPNG());
      app.quit();
    }, 1500);
  });
  win.on("closed", () => app.quit());

  // Where each control is, in screen pixels (the helper's screenshots and clicks use the same pixels).
  createServer(async (req, res) => {
    try {
      if (!win) throw new Error("No window.");
      let body: unknown = { ok: true };
      if (req.url === "/controls") {
        const list: { role: string; name: string; value?: string; x: number; y: number; w: number; h: number }[] = await win.webContents.executeJavaScript("window.__controls()");
        const b = win.getContentBounds();
        const scale = screen.getDisplayMatching(b).scaleFactor;
        body = list.map((c) => ({ ...c, x: Math.round((b.x + c.x) * scale), y: Math.round((b.y + c.y) * scale), w: Math.round(c.w * scale), h: Math.round(c.h * scale) }));
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    } catch (e) {
      res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: (e as Error).message }));
    }
  }).listen(PORT, "127.0.0.1");
});
