// Shared helpers for Helpdesk tasks.
import { breached, isOpen, type Helpdesk, type Ticket } from "../../worlds/helpdesk/src/world/index.ts";
import { check, numberIn, sameText, type Change, type GradeInput, type Task } from "../kit.ts";

export { breached, check, isOpen, numberIn, sameText };
export type { Helpdesk, Ticket };

export function records(h: Helpdesk) {
  const by = <T extends { id: string }>(xs: T[]) => Object.fromEntries(xs.map((x) => [x.id, x]));
  return { org: { org: h.org }, agents: by(h.agents), customers: by(h.customers), tickets: by(h.tickets), macros: by(h.macros) };
}

export type HTask = Omit<Task<Helpdesk>, "world" | "records" | "timeLimitSec" | "maxSteps"> & { timeLimitSec?: number; maxSteps?: number };

export function task(t: HTask): Task<Helpdesk> {
  const limits = { easy: [300, 30], medium: [600, 60], hard: [900, 100] }[t.difficulty];
  return { world: "helpdesk", records, timeLimitSec: t.timeLimitSec ?? limits[0], maxSteps: t.maxSteps ?? limits[1], ...t, id: `helpdesk/${t.id}` };
}

export const open = (h: Helpdesk) => h.tickets.filter(isOpen);
export const after = (g: GradeInput<Helpdesk>, id: string) => g.end.tickets.find((t) => t.id === id)!;
export const customer = (h: Helpdesk, id: string) => h.customers.find((c) => c.id === id)!;
export const agentIn = (h: Helpdesk, team: string) => h.agents.find((a) => a.team === team)!;
// Messages added to a ticket during the attempt.
export const newMessages = (g: GradeInput<Helpdesk>, id: string) => after(g, id).messages.slice(g.start.tickets.find((t) => t.id === id)!.messages.length);

export function changedOnly(c: Change, id: string, fields: string[]) {
  if (c.kind !== "changed" || c.collection !== "tickets" || c.id !== id) return false;
  for (const k of Object.keys({ ...c.before, ...c.after })) if (!fields.includes(k) && JSON.stringify(c.before[k]) !== JSON.stringify(c.after[k])) return false;
  return true;
}
export const onAny = (c: Change, ids: string[], fields: string[]) => ids.some((id) => changedOnly(c, id, fields));
export const isNewTicket = (c: Change) => c.kind === "added" && c.collection === "tickets";

// Open duplicates: the same customer and subject as an older open ticket.
export function duplicates(h: Helpdesk): { keep: Ticket; dupe: Ticket }[] {
  const out: { keep: Ticket; dupe: Ticket }[] = [];
  for (const dupe of open(h)) {
    const keep = open(h).find((k) => k.id !== dupe.id && k.customerId === dupe.customerId && k.subject === dupe.subject && k.id < dupe.id);
    if (keep && !out.some((o) => o.dupe.id === keep.id)) out.push({ keep, dupe });
  }
  return out;
}
