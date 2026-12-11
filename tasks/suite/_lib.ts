// Tasks across apps. The data is { ledgerly, crm, helpdesk, inbox } (only the worlds the task uses), every copy
// from its "linked" seed: the same company, Harbor Supply Co., everywhere. Tools are `<world>_<action>`.
import type { Ledger } from "../../worlds/ledgerly/src/world/model.ts";
import type { Crm } from "../../worlds/crm/src/world/model.ts";
import type { Helpdesk } from "../../worlds/helpdesk/src/world/index.ts";
import type { Inbox } from "../../worlds/inbox/src/world/index.ts";
import { records as lRecords, m } from "../ledgerly/_lib.ts";
import { records as cRecords } from "../crm/_lib.ts";
import { records as hRecords } from "../helpdesk/_lib.ts";
import { records as iRecords } from "../inbox/_lib.ts";
import { check, numberIn, sameText, type Change, type GradeInput, type Task } from "../kit.ts";

export { check, m, numberIn, sameText };
export type Suite = { ledgerly: Ledger; crm: Crm; helpdesk: Helpdesk; inbox: Inbox };

const RECORDS = { ledgerly: lRecords, crm: cRecords, helpdesk: hRecords, inbox: iRecords } as Record<string, (d: never) => Record<string, Record<string, unknown>>>;

export function records(d: Partial<Suite>) {
  const out: Record<string, Record<string, unknown>> = {};
  for (const [w, data] of Object.entries(d)) for (const [coll, recs] of Object.entries(RECORDS[w](data as never))) out[`${w}:${coll}`] = recs;
  return out;
}

export type STask = Omit<Task<Suite>, "world" | "records" | "timeLimitSec" | "maxSteps" | "seed"> & { worlds: string[]; timeLimitSec?: number; maxSteps?: number };

export function task(t: STask): Task<Suite> {
  const limits = { easy: [600, 40], medium: [900, 80], hard: [1200, 120] }[t.difficulty];
  return {
    world: "suite",
    seed: "linked",
    records: records as never,
    timeLimitSec: t.timeLimitSec ?? limits[0],
    maxSteps: t.maxSteps ?? limits[1],
    ...t,
    // Reading a thread in the inbox marks it read: never damage.
    allowed: (c, g) => inboxRead(c) || t.allowed(c, g),
    id: `suite/${t.id}`,
  };
}

// A change in one world, with the world's own collection name.
export const inWorld = (c: Change, world: string, collection: string) => c.collection === `${world}:${collection}`;
export function fieldsOnly(c: Change, world: string, collection: string, id: string, fields: string[]) {
  if (c.kind !== "changed" || !inWorld(c, world, collection) || c.id !== id) return false;
  return Object.keys({ ...c.before, ...c.after }).every((k) => fields.includes(k) || JSON.stringify(c.before[k]) === JSON.stringify(c.after[k]));
}
export const added = (c: Change, world: string, collection: string) => c.kind === "added" && inWorld(c, world, collection);
const inboxRead = (c: Change) =>
  c.kind === "changed" && c.collection === "inbox:messages" && Object.keys({ ...c.before, ...c.after }).every((k) => k === "read" || JSON.stringify(c.before[k]) === JSON.stringify(c.after[k]));
export const sentMail = (c: Change) => added(c, "inbox", "messages") && c.after.folder === "sent";

export const newOf = <T extends { id: string }>(before: T[], after: T[]) => after.filter((x) => !before.some((y) => y.id === x.id));
export const usd = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export type G = GradeInput<Suite>;

// Finding the same customer across apps (by email).
export const ledgerCustomer = (s: Suite, email: string) => s.ledgerly.customers.find((c) => c.email === email)!;
export const hdCustomer = (s: Suite, email: string) => s.helpdesk.customers.find((c) => c.email === email)!;
export const crmContact = (s: Suite, email: string) => s.crm.contacts.find((c) => c.email === email && !c.mergedInto)!;
