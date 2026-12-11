// Shared helpers for Inbox tasks. Reading a thread marks it read, so `read` changes are never damage.
import type { Inbox, Message } from "../../worlds/inbox/src/world/index.ts";
import { check, numberIn, sameText, type Change, type GradeInput, type Task } from "../kit.ts";

export { check, numberIn, sameText };
export type { Inbox, Message };

export function records(b: Inbox) {
  return { owner: { owner: b.owner, today: b.today }, labels: { labels: b.labels }, messages: Object.fromEntries(b.messages.map((m) => [m.id, m])) };
}

export type ITask = Omit<Task<Inbox>, "world" | "records" | "timeLimitSec" | "maxSteps" | "allowed"> & { allowed: (c: Change, g: GradeInput<Inbox>) => boolean; timeLimitSec?: number; maxSteps?: number };

// Only the read flag changed (opening a thread does that).
export const readOnlyChange = (c: Change) =>
  c.kind === "changed" && c.collection === "messages" && Object.keys({ ...c.before, ...c.after }).every((k) => k === "read" || JSON.stringify(c.before[k]) === JSON.stringify(c.after[k]));

export function task(t: ITask): Task<Inbox> {
  const limits = { easy: [300, 30], medium: [600, 60], hard: [900, 100] }[t.difficulty];
  return { world: "inbox", records, timeLimitSec: t.timeLimitSec ?? limits[0], maxSteps: t.maxSteps ?? limits[1], ...t, allowed: (c, g) => readOnlyChange(c) || t.allowed(c, g), id: `inbox/${t.id}` };
}

export const inbox = (b: Inbox) => b.messages.filter((m) => m.folder === "inbox");
export const after = (g: GradeInput<Inbox>, id: string) => g.end.messages.find((m) => m.id === id)!;
export const sent = (g: GradeInput<Inbox>) => g.end.messages.filter((m) => m.folder === "sent" && !g.start.messages.some((x) => x.id === m.id));
export const isSent = (c: Change) => c.kind === "added" && c.collection === "messages" && c.after.folder === "sent";
export function changedOnly(c: Change, ids: string[], fields: string[]) {
  if (c.kind !== "changed" || c.collection !== "messages" || !ids.includes(c.id)) return false;
  return Object.keys({ ...c.before, ...c.after }).every((k) => fields.includes(k) || k === "read" || JSON.stringify(c.before[k]) === JSON.stringify(c.after[k]));
}
export const newest = (ms: Message[]) => [...ms].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.id < b.id ? 1 : -1))[0];
// Threads we already answered (a message of ours in the same thread).
export const answered = (b: Inbox, m: Message) => b.messages.some((x) => x.threadId === m.threadId && x.from === b.owner.email);
