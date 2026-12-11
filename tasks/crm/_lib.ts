// Shared helpers for CRM tasks.
import { activeContacts, addDays, daysBetween, dollars, isOpen, lastTouch, REGIONS, staleDeals, type Contact, type Crm, type Deal, type Owner } from "../../worlds/crm/src/world/model.ts";
import { check, type Change, type GradeInput, type Task } from "../kit.ts";

export { activeContacts, addDays, check, daysBetween, dollars, isOpen, lastTouch, REGIONS, staleDeals };
export type { Contact, Crm, Deal, Owner };

export function records(c: Crm) {
  const by = <T extends { id: string }>(xs: T[]) => Object.fromEntries(xs.map((x) => [x.id, x]));
  return { org: { org: c.org }, owners: by(c.owners), companies: by(c.companies), contacts: by(c.contacts), deals: by(c.deals), activities: by(c.activities), notes: by(c.notes) };
}

export type CTask = Omit<Task<Crm>, "world" | "records" | "timeLimitSec" | "maxSteps"> & { timeLimitSec?: number; maxSteps?: number };

export function task(t: CTask): Task<Crm> {
  const limits = { easy: [300, 30], medium: [600, 60], hard: [900, 100] }[t.difficulty];
  return { world: "crm", records, timeLimitSec: t.timeLimitSec ?? limits[0], maxSteps: t.maxSteps ?? limits[1], ...t, id: `crm/${t.id}` };
}

export const usd = (cents: number) => `$${dollars(cents).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const company = (c: Crm, id: string) => c.companies.find((x) => x.id === id)!;
export const owner = (c: Crm, id: string | null) => c.owners.find((x) => x.id === id)!;
export const contact = (c: Crm, id: string) => c.contacts.find((x) => x.id === id)!;
export const open = (c: Crm) => c.deals.filter(isOpen);
export const deal = (g: GradeInput<Crm>, id: string) => g.end.deals.find((d) => d.id === id)!;

export function added<K extends "activities" | "notes" | "deals" | "contacts">(g: GradeInput<Crm>, kind: K): Crm[K] {
  const before = new Set(g.start[kind].map((x) => x.id));
  return g.end[kind].filter((x) => !before.has(x.id)) as Crm[K];
}

export const isNew = (c: Change, collection: string) => c.kind === "added" && c.collection === collection;
export function changedOnly(c: Change, collection: string, id: string, fields: string[]) {
  if (c.kind !== "changed" || c.collection !== collection || c.id !== id) return false;
  for (const k of Object.keys({ ...c.before, ...c.after })) if (!fields.includes(k) && JSON.stringify(c.before[k]) !== JSON.stringify(c.after[k])) return false;
  return true;
}

// Duplicate contacts: same email ignoring case; the older one is kept.
export function duplicates(c: Crm): { keep: Contact; dupe: Contact }[] {
  const out: { keep: Contact; dupe: Contact }[] = [];
  const list = activeContacts(c).filter((x) => x.email);
  for (const dupe of list) {
    const keep = list.find((k) => k.id !== dupe.id && k.email.toLowerCase() === dupe.email.toLowerCase() && k.createdAt < dupe.createdAt);
    if (keep) out.push({ keep, dupe });
  }
  return out;
}

// What merge_contacts changes, as allowed changes.
export function mergeAllowed(c: Change, g: GradeInput<Crm>): boolean {
  return duplicates(g.start).some(
    ({ keep, dupe }) =>
      changedOnly(c, "contacts", dupe.id, ["mergedInto"]) ||
      changedOnly(c, "contacts", keep.id, ["email", "phone", "title", "ownerId", "companyId"]) ||
      (c.collection === "deals" && c.kind === "changed" && c.before.contactId === dupe.id && changedOnly(c, "deals", c.id, ["contactId"])) ||
      (c.collection === "activities" && c.kind === "changed" && c.before.contactId === dupe.id && changedOnly(c, "activities", c.id, ["contactId"])) ||
      (c.collection === "notes" && c.kind === "changed" && c.before.targetId === dupe.id && changedOnly(c, "notes", c.id, ["targetId"])),
  );
}

export const repFor = (c: Crm, region: string) => c.owners.find((o) => o.region === region)!;
