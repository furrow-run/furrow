// Replays and exports, all on this computer (recordings never leave it).
//   furrow replay [runId]        opens a local viewer: runs → attempts → a step-by-step replay
//   furrow export <runId> --format json|openai|tinker [--out file]
import { createServer, type Server } from "node:http";
import { createReadStream, existsSync } from "node:fs";
import { join, normalize } from "node:path";
import { listRuns, loadRun, runDir, summarize, type RunFile } from "./run.ts";
import { loadAttempts } from "./results.ts";
import type { AttemptRecord, StepChange } from "./engine.ts";

/* ---------------- Rebuilding the final data from the recording ---------------- */

type Records = Record<string, Record<string, unknown>>;

// Starts from the copy's starting records and applies every step's recorded changes in order. If the recording
// is complete, this equals the copy's real final records.
export function replayRecords(start: Records, steps: { changes?: StepChange[] }[]): Records {
  const out: Records = structuredClone(start);
  for (const s of steps) {
    for (const c of s.changes ?? []) {
      out[c.collection] = out[c.collection] ?? {};
      if (c.kind === "removed") delete out[c.collection][c.id];
      else out[c.collection][c.id] = structuredClone(c.after);
    }
  }
  return out;
}

/* ---------------- Exports ---------------- */

// One attempt, as the JSON agent builders train on: the task, every step and the grade.
export function attemptJson(run: RunFile, rec: AttemptRecord) {
  return {
    format: "furrow.attempt.v1",
    run: run.id,
    agent: run.agentName,
    mode: rec.mode,
    task: { id: rec.taskId, world: rec.world, title: rec.taskTitle, instructions: rec.instructions },
    tools: rec.tools ?? [],
    steps: rec.steps.map((s) => ({ n: s.n, at: s.at, tool: s.tool, input: s.input, ok: s.ok, output: s.output, ms: s.ms, changes: s.changes ?? [] })),
    answer: rec.answer,
    state: rec.state,
    reason: rec.reason,
    grade: rec.grade,
    startedAt: rec.startedAt,
    endedAt: rec.endedAt,
  };
}

const short = (v: unknown) => {
  if (v && typeof v === "object" && "screenshot" in (v as object)) {
    const { screenshot, ...rest } = v as Record<string, unknown>;
    void screenshot;
    return JSON.stringify(rest);
  }
  return typeof v === "string" ? v : JSON.stringify(v);
};

// The attempt as a chat with tool calls: system, the task, then each tool call and its result.
function conversation(rec: AttemptRecord) {
  const messages: Record<string, unknown>[] = [
    { role: "system", content: `You are doing a task in ${rec.world}, an app. Use the tools, then call submit.` },
    { role: "user", content: rec.instructions ?? rec.taskTitle ?? rec.taskId },
  ];
  rec.steps.forEach((s, i) => {
    const id = `call_${i + 1}`;
    messages.push({ role: "assistant", content: null, tool_calls: [{ id, type: "function", function: { name: s.tool, arguments: JSON.stringify(s.input ?? {}) } }] });
    messages.push({ role: "tool", tool_call_id: id, content: short(s.output) });
  });
  const sid = `call_${rec.steps.length + 1}`;
  messages.push({ role: "assistant", content: null, tool_calls: [{ id: sid, type: "function", function: { name: "submit", arguments: JSON.stringify(rec.answer ? { answer: rec.answer } : {}) } }] });
  return messages;
}

const openaiTools = (rec: AttemptRecord) =>
  (rec.tools ?? []).map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.inputSchema } }));

// OpenAI fine-tuning: chat lines with tool calls (passed attempts only, so the model learns good runs), plus a
// prompts file for reinforcement fine-tuning, with each task's grade kept as the reference.
// Tinker: every attempt's conversation with its score as the reward, for RL.
export function exportRun(run: RunFile, format: "json" | "openai" | "tinker"): { name: string; body: string }[] {
  const recs = loadAttempts(runDir(run.id)).sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1));
  if (format === "json") return [{ name: `${run.id}.json`, body: JSON.stringify({ run: run.id, summary: summarize(run), attempts: recs.map((r) => attemptJson(run, r)) }, null, 2) }];
  if (format === "openai") {
    const sft = recs.filter((r) => r.state === "passed").map((r) => JSON.stringify({ messages: conversation(r), tools: openaiTools(r), parallel_tool_calls: false }));
    const seen = new Set<string>();
    const rft = recs
      .filter((r) => !seen.has(r.taskId) && seen.add(r.taskId))
      .map((r) =>
        JSON.stringify({
          messages: [{ role: "user", content: r.instructions ?? r.taskTitle }],
          task_id: r.taskId,
          tools: openaiTools(r),
          reference: { kind: r.answer !== null ? "answer" : "change", checks: r.grade?.checks.map((c) => c.name) ?? [] },
        }),
      );
    return [
      { name: `${run.id}.openai-sft.jsonl`, body: sft.join("\n") + (sft.length ? "\n" : "") },
      { name: `${run.id}.openai-rft.jsonl`, body: rft.join("\n") + (rft.length ? "\n" : "") },
    ];
  }
  const lines = recs.map((r) => JSON.stringify({ messages: conversation(r), reward: r.grade?.score ?? 0, passed: r.state === "passed", task_id: r.taskId, attempt_id: r.id }));
  return [{ name: `${run.id}.tinker.jsonl`, body: lines.join("\n") + (lines.length ? "\n" : "") }];
}

/* ---------------- The local viewer ---------------- */

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const page = (title: string, body: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · Furrow replay</title><style>
:root{--ink:#121212;--body:#34332f;--muted:#6b6a65;--line:#e6e4df;--paper:#fcfcfb;--bg:#f3f4f6;--green:#2f6b3a;--red:#b4412c}
*{box-sizing:border-box}body{margin:0;font:14px/1.5 system-ui,sans-serif;color:var(--ink);background:var(--bg)}
header{background:var(--paper);border-bottom:1px solid var(--line);padding:14px 24px;display:flex;gap:16px;align-items:center}
header a{color:var(--ink);text-decoration:none;font-weight:600}main{max-width:1200px;margin:0 auto;padding:24px}
.card{background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:16px 20px;margin-bottom:16px}
table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:6px 8px;border-top:1px solid var(--line);vertical-align:top}
th{font:11px ui-monospace,monospace;text-transform:uppercase;color:var(--muted);border-top:0}a{color:var(--green)}
.mono{font-family:ui-monospace,monospace;font-size:12px}.muted{color:var(--muted)}.ok{color:var(--green)}.bad{color:var(--red)}
.grid{display:grid;grid-template-columns:340px 1fr;gap:16px}@media(max-width:860px){.grid{grid-template-columns:1fr}}
.steps{max-height:75vh;overflow:auto;padding:0;margin:0;list-style:none}.steps li{padding:8px 10px;border-radius:8px;cursor:pointer;border:1px solid transparent}
.steps li.on{background:#e7f1e8;border-color:#bcd6c0}.steps li:hover{background:#eef3ef}
pre{white-space:pre-wrap;word-break:break-word;background:#fff;border:1px solid var(--line);border-radius:8px;padding:10px;font-size:12px;max-height:340px;overflow:auto}
img.shot{width:100%;border:1px solid var(--line);border-radius:8px}.pill{font:11px ui-monospace,monospace;text-transform:uppercase;padding:2px 6px;border-radius:6px;background:#eee}
</style></head><body><header><a href="/">Furrow replay</a><span class="muted">Recordings stay on this computer.</span></header><main>${body}</main></body></html>`;

function runsPage(): string {
  const rows = listRuns()
    .map((r) => {
      const s = summarize(r);
      return `<tr><td><a href="/run/${esc(r.id)}">${esc(r.id)}</a></td><td>${esc(r.agentName)}</td><td>${esc(r.mode)}</td><td>${s.passed}/${s.done}</td><td>${esc(r.status)}</td><td class="muted">${esc(r.createdAt.slice(0, 16).replace("T", " "))}</td></tr>`;
    })
    .join("");
  return page("Runs", `<h1>Runs</h1><div class="card"><table><tr><th>Run</th><th>Agent</th><th>Mode</th><th>Passed</th><th>Status</th><th>Started</th></tr>${rows || `<tr><td colspan="6" class="muted">No runs here yet.</td></tr>`}</table></div>`);
}

function runPage(run: RunFile): string {
  const recs = loadAttempts(runDir(run.id)).sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1));
  const rows = recs
    .map((r) => `<tr><td><a href="/attempt/${esc(run.id)}/${esc(r.id)}">${esc(r.taskId)}</a></td><td><span class="pill">${esc(r.state)}</span></td><td>${r.grade?.score ?? 0}</td><td>${r.steps.length}</td><td class="muted">${esc(r.reason)}</td></tr>`)
    .join("");
  const ex = (f: string) => `<a href="/export/${esc(run.id)}/${f}">${f}</a>`;
  return page(run.id, `<p class="mono"><a href="/">Runs</a> / ${esc(run.id)}</p><h1>${esc(run.agentName)} · ${summarize(run).passed}/${summarize(run).done} passed</h1>
<p>Download for training: ${ex("json")} · ${ex("openai")} · ${ex("tinker")}</p>
<div class="card"><table><tr><th>Task</th><th>Result</th><th>Score</th><th>Steps</th><th>Why it ended</th></tr>${rows}</table></div>`);
}

function attemptPage(run: RunFile, rec: AttemptRecord): string {
  const data = JSON.stringify(attemptJson(run, rec)).replace(/</g, "\\u003c");
  const checks = (rec.grade?.checks ?? []).map((c) => `<li class="${c.passed ? "ok" : "bad"}">${c.passed ? "✓" : "✗"} ${esc(c.name)}${c.passed ? "" : ` <span class="muted">(${esc(c.reason)})</span>`}</li>`).join("");
  return page(
    rec.taskId,
    `<p class="mono"><a href="/">Runs</a> / <a href="/run/${esc(run.id)}">${esc(run.id)}</a> / ${esc(rec.id)}</p>
<h1>${esc(rec.taskTitle ?? rec.taskId)} <span class="pill">${esc(rec.state)}</span></h1>
<p class="muted">${esc(rec.instructions)}</p>
<p><a href="/download/${esc(run.id)}/${esc(rec.id)}">Download this attempt (JSON)</a> · step with ← →</p>
<div class="grid"><div class="card"><ol class="steps" id="steps"></ol></div><div><div class="card" id="detail"></div>
<div class="card"><h3>Grade: ${rec.grade?.score ?? 0}</h3><ul>${checks}</ul>${rec.answer !== null ? `<p>Answer: <b>${esc(rec.answer)}</b></p>` : ""}</div></div></div>
<script>
const A=${data};const RUN=${JSON.stringify(run.id)};let at=0;
const esc=(s)=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const list=document.getElementById("steps"),detail=document.getElementById("detail");
A.steps.forEach((s,i)=>{const li=document.createElement("li");li.dataset.i=i;li.innerHTML='<span class="mono">'+s.n+'</span> <b>'+esc(s.tool)+'</b> <span class="'+(s.ok?'ok':'bad')+'">'+(s.ok?'ok':'refused')+'</span><br><span class="muted mono">'+esc(JSON.stringify(s.input)).slice(0,90)+'</span>';li.onclick=()=>show(i);list.appendChild(li);});
function show(i){if(!A.steps.length){detail.innerHTML='<p class="muted">No steps: the agent did nothing.</p>';return;}at=Math.max(0,Math.min(A.steps.length-1,i));const s=A.steps[at];
[...list.children].forEach((li,j)=>li.classList.toggle("on",j===at));list.children[at].scrollIntoView({block:"nearest"});
let h='<h3>Step '+s.n+': '+esc(s.tool)+'</h3><p class="mono muted">'+esc(s.at)+' · '+s.ms+' ms</p><p>Input</p><pre>'+esc(JSON.stringify(s.input,null,2))+'</pre>';
if(s.output&&s.output.screenshot){h+='<img class="shot" alt="Screenshot after step '+s.n+'" src="/screens/'+RUN+'/'+s.output.screenshot.split(/[\\\\/]/).slice(-2).join("/")+'">';}
else{h+='<p>Result</p><pre>'+esc(JSON.stringify(s.output,null,2))+'</pre>';}
if(s.changes&&s.changes.length){h+='<p>What changed in the data</p><table><tr><th>Record</th><th>Change</th></tr>'+s.changes.map(c=>'<tr><td class="mono">'+esc(c.collection)+' '+esc(c.id)+'</td><td>'+esc(c.kind)+(c.fields.length?': '+c.fields.map(f=>esc(f)+' '+esc(JSON.stringify(c.before&&c.before[f]))+' → '+esc(JSON.stringify(c.after&&c.after[f]))).join('<br>'):'')+'</td></tr>').join('')+'</table>';}
else{h+='<p class="muted">No data changed.</p>';}
detail.innerHTML=h;}
document.addEventListener("keydown",e=>{if(e.key==="ArrowDown"||e.key==="ArrowRight"){show(at+1);e.preventDefault();}if(e.key==="ArrowUp"||e.key==="ArrowLeft"){show(at-1);e.preventDefault();}});
show(0);
</script>`,
  );
}

export function replayServer(port = 0): Promise<{ server: Server; url: string }> {
  const server = createServer((req, res) => {
    const send = (status: number, body: string, type = "text/html; charset=utf-8", extra: Record<string, string> = {}) => {
      res.writeHead(status, { "Content-Type": type, ...extra });
      res.end(body);
    };
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
      if (parts.length === 0) return send(200, runsPage());
      const [kind, runId, attId] = parts;
      const run = runId ? loadRun(runId) : null;
      if (!run) return send(404, page("Not found", "<p>No such run.</p>"));
      if (kind === "run") return send(200, runPage(run));
      if (kind === "export") {
        const fmt = attId as "json" | "openai" | "tinker";
        if (!["json", "openai", "tinker"].includes(fmt)) return send(404, "Unknown format", "text/plain");
        const files = exportRun(run, fmt);
        // One file downloads as it is; OpenAI's two files come as one JSON bundle {name: content}.
        if (files.length === 1) return send(200, files[0].body, "application/octet-stream", { "Content-Disposition": `attachment; filename="${files[0].name}"` });
        return send(200, JSON.stringify(Object.fromEntries(files.map((f) => [f.name, f.body]))), "application/json", { "Content-Disposition": `attachment; filename="${run.id}.${fmt}.json"` });
      }
      const rec = loadAttempts(runDir(run.id)).find((r) => r.id === attId);
      if (kind === "screens") {
        // /screens/<run>/<attemptId>/<file>.png
        const rel = normalize(parts.slice(2).join("/"));
        const file = join(runDir(run.id), "screens", rel);
        if (rel.startsWith("..") || !file.startsWith(join(runDir(run.id), "screens")) || !existsSync(file)) return send(404, "", "text/plain");
        res.writeHead(200, { "Content-Type": "image/png" });
        return void createReadStream(file).pipe(res);
      }
      if (!rec) return send(404, page("Not found", "<p>No such attempt.</p>"));
      if (kind === "attempt") return send(200, attemptPage(run, rec));
      if (kind === "download") return send(200, JSON.stringify(attemptJson(run, rec), null, 2), "application/json", { "Content-Disposition": `attachment; filename="${rec.id}.json"` });
      return send(404, page("Not found", ""));
    } catch (e) {
      return send(500, page("Error", `<pre>${esc((e as Error).message)}</pre>`));
    }
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve({ server, url: `http://127.0.0.1:${(server.address() as { port: number }).port}` })));
}
