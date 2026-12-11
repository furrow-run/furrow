// `furrow init`: adds Furrow to an app in one go. Detects Next.js or Express, adds the control routes, writes a
// starter world (a working example to replace with the app's real data), 3 example tasks, the secret, a
// furrow.json, and a skill file so a coding agent can finish the job. Prints what's left.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
// The SDK version apps get. Read from the SDK itself (built into the npm package), so it can't fall behind.
import sdkPkg from "../../sdk/package.json" with { type: "json" };

export type InitResult = { framework: "next" | "express"; files: string[]; notes: string[] };

const SDK_DIR = fileURLToPath(new URL("../../sdk/", import.meta.url));

function write(root: string, rel: string, text: string, files: string[], overwrite = false) {
  const p = join(root, rel);
  if (existsSync(p) && !overwrite) return;
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, text);
  files.push(rel);
}

export function detect(root: string): "next" | "express" | null {
  const pkgPath = join(root, "package.json");
  if (!existsSync(pkgPath)) return null;
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  if (deps.next) return "next";
  if (deps.express) return "express";
  return null;
}

export function init(root: string, opts: { url?: string; sdk?: string } = {}): InitResult {
  const framework = detect(root);
  if (!framework) throw new Error("Couldn't find Next.js or Express in package.json. Furrow init supports those two; for anything else, see the docs.");
  const files: string[] = [];
  const notes: string[] = [];
  const pkgPath = join(root, "package.json");
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));

  // The SDK: the published package, or this computer's copy when developing Furrow itself.
  pkg.dependencies = pkg.dependencies ?? {};
  if (!pkg.dependencies["@furrow-run/sdk"]) {
    const local = opts.sdk ?? (process.env.FURROW_SDK_PATH || (existsSync(join(SDK_DIR, "dist/index.js")) ? SDK_DIR : ""));
    pkg.dependencies["@furrow-run/sdk"] = local ? `file:${relative(root, local).replace(/\\/g, "/") || "."}` : `^${sdkPkg.version}`;
    writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
    files.push("package.json");
  }

  const ext = framework === "next" ? "ts" : "mjs";
  const worldFile = framework === "next" ? (existsSync(join(root, "src")) ? "src/furrow/world.ts" : "furrow/world.ts") : "furrow/world.mjs";
  write(root, worldFile, starterWorld(ext), files);
  write(root, "furrow.tasks.json", `${JSON.stringify({ tasks: STARTER_TASKS }, null, 2)}\n`, files);

  const port = framework === "next" ? 3000 : Number(/PORT\)?\s*\|\|\s*(\d+)/.exec(readMain(root) ?? "")?.[1] ?? 3000);
  const url = opts.url ?? `http://localhost:${port}`;
  write(root, "furrow.json", `${JSON.stringify({ world: worldFile, tasks: "furrow.tasks.json", url }, null, 2)}\n`, files);

  // The secret, in the env file the framework reads.
  const envFile = framework === "next" ? ".env.local" : ".env";
  const envPath = join(root, envFile);
  const env = existsSync(envPath) ? readFileSync(envPath, "utf8") : "";
  if (!/^FURROW_SECRET=/m.test(env)) {
    writeFileSync(envPath, `${env}${env && !env.endsWith("\n") ? "\n" : ""}FURROW_SECRET=fs_${randomBytes(24).toString("base64url")}\nFURROW_APP_URL=${url}\n`);
    files.push(envFile);
  }

  if (framework === "next") {
    const appDir = existsSync(join(root, "src/app")) ? "src/app" : "app";
    const importPath = worldFile.startsWith("src/") ? "@/furrow/world" : "../../../furrow/world";
    write(root, `${appDir}/%5Ffurrow/[...path]/route.ts`, nextRoute(importPath), files);
  } else {
    const main = mainFile(root);
    const src = main ? readFileSync(join(root, main), "utf8") : "";
    const appLine = /^(\s*)(const|let|var)\s+(\w+)\s*=\s*express\(\)\s*;?\s*$/m.exec(src);
    // The world's path as the server file imports it.
    const fromMain = relative(dirname(main ?? "."), worldFile).replace(/\\/g, "/");
    const worldImport = `import { world as furrowWorld } from "${fromMain.startsWith(".") ? fromMain : `./${fromMain}`}";`;
    if (main && appLine && !src.includes("furrowExpress")) {
      const name = appLine[3];
      const imports = `import { furrowExpress } from "@furrow-run/sdk/express";\n${worldImport}\n`;
      const withUse = src.replace(appLine[0], `${appLine[0]}\n${appLine[1]}${name}.use(furrowExpress(furrowWorld));`);
      writeFileSync(join(root, main), imports + withUse);
      files.push(main);
    } else if (!src.includes("furrowExpress")) {
      notes.push(`Add to your server: import { furrowExpress } from "@furrow-run/sdk/express"; ${worldImport} app.use(furrowExpress(furrowWorld));`);
    }
  }

  write(root, ".claude/skills/furrow-world/SKILL.md", skill(worldFile, framework), files);
  notes.push(
    "Run npm install, start your app, then run `npx furrow check`.",
    `Then replace the starter world in ${worldFile} with your app's real data (a coding agent can do it: see .claude/skills/furrow-world/SKILL.md).`,
    "Register the app on the Furrow website (your team → Apps) with its address and FURROW_SECRET, then `npx furrow push --app <id> --key <key>`.",
  );
  return { framework, files, notes };
}

function mainFile(root: string): string | null {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  for (const c of [pkg.main, "server.mjs", "server.js", "index.mjs", "index.js", "app.js", "src/server.js", "src/index.js"]) if (c && existsSync(join(root, c))) return c;
  return null;
}

function readMain(root: string): string | null {
  const m = mainFile(root);
  return m ? readFileSync(join(root, m), "utf8") : null;
}

const nextRoute = (importPath: string) => `// Furrow's control routes for this app (added by \`npx furrow init\`). The folder is spelled %5Ffurrow
// because Next hides folders that start with "_"; the URL is /_furrow/...
import { furrowRoutes } from "@furrow-run/sdk/next";
import { world } from "${importPath}";

export const dynamic = "force-dynamic";
export const { GET, POST, DELETE } = furrowRoutes(world);
`;

const starterWorld = (ext: "ts" | "mjs") => `// Your app plugged into Furrow (made by \`npx furrow init\`).
//
// This starter is a working example (a small notes app) so \`npx furrow check\` passes straight away.
// Replace it with your app's real data:
//   - seeds: functions that build a realistic fake company's data (same number in, same data out)
//   - actions: what an agent can do, each calling your app's real logic on that data
// Keep each copy's data in one plain object: Furrow makes a private copy per attempt.
import { ActionError, defineWorld } from "@furrow-run/sdk";

export const world = defineWorld({
  name: "my-app",
  title: "My app",
  description: "Replace with one sentence about what your app does.",
  seeds: {
    default: {
      description: "A small team with a few notes",
      make: () => ({
        notes: [
          { id: "n1", title: "Kickoff agenda", body: "Goals, owners, dates", pinned: false },
          { id: "n2", title: "Vendor list", body: "Paper, toner, coffee", pinned: true },
          { id: "n3", title: "Old draft", body: "Delete me", pinned: false },
        ],
        counter: 3,
      }),
    },
  },
  actions: [
    {
      name: "list_notes",
      description: "List every note.",
      readOnly: true,
      input: { type: "object", properties: {} },
      run: (d${ext === "ts" ? ": any" : ""}) => d.notes,
    },
    {
      name: "add_note",
      description: "Add a note.",
      input: { type: "object", properties: { title: { type: "string", minLength: 1 }, body: { type: "string" } }, required: ["title"] },
      run: (d${ext === "ts" ? ": any, i: any" : ", i"}) => {
        const note = { id: \`n\${++d.counter}\`, title: i.title, body: i.body ?? "", pinned: false };
        d.notes.push(note);
        return note;
      },
    },
    {
      name: "pin_note",
      description: "Pin a note to the top.",
      input: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
      run: (d${ext === "ts" ? ": any, i: any" : ", i"}) => {
        const note = d.notes.find((n${ext === "ts" ? ": any" : ""}) => n.id === i.id);
        if (!note) throw new ActionError(\`No note \${i.id}.\`);
        note.pinned = true;
        return note;
      },
    },
  ],
});
`;

const STARTER_TASKS = [
  {
    id: "pin-agenda",
    title: "Pin the kickoff agenda",
    instructions: "Pin the note called \"Kickoff agenda\" so it shows at the top.",
    seed: "default",
    difficulty: "easy",
    kind: "change",
    checks: [{ name: "agenda is pinned", path: "notes[id=n1].pinned", op: "equals", value: true }],
    allow: ["notes[id=n1].pinned"],
    example: [{ action: "pin_note", input: { id: "n1" } }],
  },
  {
    id: "add-standup-note",
    title: "Write a standup note",
    instructions: "Add a note titled \"Standup\" with the text \"Blocked on design review\".",
    seed: "default",
    difficulty: "easy",
    kind: "change",
    checks: [
      { name: "standup note added", path: "notes[title=Standup].body", op: "contains", value: "design review" },
      { name: "four notes now", path: "notes", op: "count", value: 4 },
    ],
    allow: ["notes[+]", "counter"],
    example: [{ action: "add_note", input: { title: "Standup", body: "Blocked on design review" } }],
  },
  {
    id: "count-pinned",
    title: "How many notes are pinned?",
    instructions: "How many notes are pinned right now? Answer with a number.",
    seed: "default",
    difficulty: "easy",
    kind: "answer",
    checks: [{ op: "answer_number", value: 1 }],
    allow: [],
    exampleAnswer: "1",
  },
];

const skill = (worldFile: string, framework: string) => `---
name: furrow-world
description: Finish plugging this app into Furrow (AI agents train on it and pay per try): model the app's data as a Furrow world, write tasks, and make \`npx furrow check\` pass.
---

# Plug this app into Furrow

\`npx furrow init\` added Furrow to this ${framework === "next" ? "Next.js" : "Express"} app with a **starter** world (a small notes example) in
\`${worldFile}\` and three example tasks in \`furrow.tasks.json\`. Your job: replace the starter with this app's
real data and actions, then write real tasks.

## 1. The world (\`${worldFile}\`)

- **Data**: one plain JSON object per copy holding everything an agent can see and change (lists of records with
  an \`id\` work best: \`{ projects: [...], tasks: [...] }\`). Furrow makes a private copy of it for every attempt.
- **seeds**: each returns a realistic fake company's data. Same seed number in, same data out (use \`rng(n)\` from
  \`@furrow-run/sdk\` for randomness). Use the app's own functions to build it where you can.
- **actions**: everything an agent may do. Each has a \`name\`, a \`description\`, an \`input\` JSON schema
  (type object), and \`run(data, input)\` that changes \`data\` in place and returns what the agent sees. Call the
  app's real logic (import it) so tries behave like the product. Throw \`ActionError\` for refusals ("No task t9").
  Mark read-only actions \`readOnly: true\`.
- Copies must stay apart: never keep state outside \`data\` (no module-level variables).

## 2. Tasks (\`furrow.tasks.json\`)

Each task: \`id\`, \`title\`, \`instructions\` (what the agent is told), \`seed\`, \`difficulty\`, \`kind\`
(\`change\` or \`answer\`), \`checks\` (rules on the final data), \`allow\` (what may change; anything else counts
as damage), and \`example\` (the steps that do it, so \`furrow check\` can prove it's doable).

Rules: \`{ "path": "tasks[id=t2].done", "op": "equals", "value": true }\`. Ops: equals, not_equals, contains,
exists, missing, count, greater_than, less_than, unchanged, answer_contains, answer_number.
Allow: \`"tasks[id=t2].done"\` (one field), \`"tasks[id=t2]"\` (one record), \`"tasks[+]"\` (new records only),
\`"tasks"\` (anything in it), \`"counters"\` (a top-level value).

## 3. Check it

Start the app, then run \`npx furrow check\`. It makes copies, resets them, checks copies stay apart, and plays
every task's example. Fix anything it marks ✗.
`;
