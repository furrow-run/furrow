// After a run, only a small summary goes up to the Furrow website: per attempt the task, state, score and
// which checks failed (with their reasons). No recordings, no app data, no agent command.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { runDir, saveRun, summarize, type RunFile } from "./run.ts";
import type { AttemptRecord } from "./engine.ts";

export const MAX_UPLOAD_BYTES = 100_000;

export function uploadBody(run: RunFile) {
  const attempts = run.slots
    .filter((s) => s.state === "done" && s.result)
    .map((s) => {
      const r = s.result!;
      const file = join(runDir(run.id), "attempts", `${r.attemptId}.json`);
      const rec = r.attemptId && existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as AttemptRecord) : null;
      return {
        id: r.attemptId,
        taskId: s.taskId,
        try: s.try,
        state: r.state,
        reason: r.reason,
        passed: r.passed,
        score: r.score,
        steps: r.steps,
        ms: r.ms,
        failed: (rec?.grade?.checks ?? []).filter((c) => !c.passed).map((c) => ({ check: c.name, reason: c.reason.slice(0, 200) })),
      };
    });
  return {
    run: { id: run.id, agentName: run.agentName, mode: run.mode, tasks: run.tasks, tries: run.tries, status: run.status, createdAt: run.createdAt, finishedAt: run.finishedAt },
    summary: summarize(run),
    attempts,
  };
}

export async function uploadRun(run: RunFile, opts: { api: string; key: string }): Promise<{ ok: true; url: string; bytes: number } | { ok: false; error: string }> {
  const body = JSON.stringify(uploadBody(run));
  const bytes = Buffer.byteLength(body);
  if (bytes > MAX_UPLOAD_BYTES) return { ok: false, error: `The summary is ${bytes} bytes; the limit is ${MAX_UPLOAD_BYTES}. Upload a smaller run.` };
  const res = await fetch(`${opts.api.replace(/\/+$/, "")}/api/v1/runs`, {
    method: "POST",
    headers: { Authorization: `Bearer ${opts.key}`, "Content-Type": "application/json" },
    body,
    signal: AbortSignal.timeout(30_000),
  }).catch((e: Error) => e);
  if (res instanceof Error) return { ok: false, error: `Couldn't reach ${opts.api}: ${res.message}` };
  const json = (await res.json().catch(() => ({}))) as { error?: string; url?: string };
  if (!res.ok) return { ok: false, error: json.error || `HTTP ${res.status}` };
  run.uploadedAt = new Date().toISOString();
  saveRun(run);
  return { ok: true, url: json.url ?? "", bytes };
}
