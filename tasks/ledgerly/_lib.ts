// Shared helpers for Ledgerly tasks: reading the books, and the damage-check record split.
import { addDays, daysBetween, dollars, invoiceMath, type Customer, type Invoice, type Ledger } from "../../worlds/ledgerly/src/world/model.ts";
import type { Change, GradeInput, Task } from "../kit.ts";

export { addDays, daysBetween, dollars, invoiceMath };
export type { Customer, Invoice, Ledger };

export function records(l: Ledger) {
  const by = <T extends { id: string }>(xs: T[]) => Object.fromEntries(xs.map((x) => [x.id, x]));
  return {
    company: { company: l.company },
    customers: by(l.customers),
    invoices: by(l.invoices),
    payments: by(l.payments),
    reminders: by(l.reminders),
    notes: by(l.notes),
  };
}

export type LTask = Omit<Task<Ledger>, "world" | "records" | "timeLimitSec" | "maxSteps"> & { timeLimitSec?: number; maxSteps?: number };

// Fills in the Ledgerly defaults: world, records, and limits by difficulty.
export function task(t: LTask): Task<Ledger> {
  const limits = { easy: [300, 30], medium: [600, 60], hard: [900, 100] }[t.difficulty];
  return { world: "ledgerly", records, timeLimitSec: t.timeLimitSec ?? limits[0], maxSteps: t.maxSteps ?? limits[1], ...t, id: `ledgerly/${t.id}` };
}

export const m = (l: Ledger, inv: Invoice) => invoiceMath(l, inv);
export const unpaid = (l: Ledger) => l.invoices.filter((i) => ["open", "overdue"].includes(m(l, i).state));
export const overdue = (l: Ledger) => l.invoices.filter((i) => m(l, i).state === "overdue");
// Overdue invoices, longest overdue first (ties by number).
export const oldestOverdue = (l: Ledger) => [...overdue(l)].sort((a, b) => (a.dueAt < b.dueAt ? -1 : a.dueAt > b.dueAt ? 1 : a.number < b.number ? -1 : 1));
export const customer = (l: Ledger, id: string) => l.customers.find((c) => c.id === id)!;
export const byNumber = (l: Ledger, n: string) => l.invoices.find((i) => i.number === n)!;
export const nameOf = (l: Ledger, inv: Invoice) => customer(l, inv.customerId).name;
export const usd = (c: number) => `$${dollars(c).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const active = (l: Ledger) => l.customers.filter((c) => !c.mergedInto);

// New records of a kind (present at the end, not at the start).
export function added<K extends "reminders" | "notes" | "payments" | "invoices" | "customers">(g: GradeInput<Ledger>, kind: K): Ledger[K] {
  const before = new Set(g.start[kind].map((x) => x.id));
  return g.end[kind].filter((x) => !before.has(x.id)) as Ledger[K];
}

// Owed per customer (open + overdue balances), in cents.
export function owed(l: Ledger, which: "unpaid" | "overdue" = "unpaid"): Map<string, number> {
  const out = new Map<string, number>();
  for (const inv of which === "unpaid" ? unpaid(l) : overdue(l)) out.set(inv.customerId, (out.get(inv.customerId) ?? 0) + m(l, inv).balance);
  return out;
}

export function topOwer(l: Ledger, which: "unpaid" | "overdue" = "unpaid"): Customer {
  const [id] = [...owed(l, which).entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
  return customer(l, id);
}

// Customers entered twice: same email domain, the newer one's name is the older one's plus a suffix.
export function duplicatePairs(l: Ledger): { keep: Customer; dupe: Customer }[] {
  const domain = (e: string) => e.split("@")[1] ?? "";
  const out = [];
  for (const dupe of active(l)) {
    const keep = active(l).find((k) => k.id !== dupe.id && dupe.name.startsWith(`${k.name} `) && domain(k.email) && domain(k.email) === domain(dupe.email) && k.createdAt < dupe.createdAt);
    if (keep) out.push({ keep, dupe });
  }
  return out;
}

// The invoice sent twice: same customer and lines as an older one, issued one day later.
export function doubleInvoice(l: Ledger): { original: Invoice; twin: Invoice } | null {
  for (const twin of l.invoices) {
    const original = l.invoices.find(
      (o) => o.id !== twin.id && o.customerId === twin.customerId && JSON.stringify(o.lines) === JSON.stringify(twin.lines) && addDays(o.issuedAt, 1) === twin.issuedAt,
    );
    if (original && twin.status !== "void") return { original, twin };
  }
  return null;
}

/* ---- "allowed" building blocks ---- */

export const isNew = (c: Change, collection: string) => c.kind === "added" && c.collection === collection;
export const changedOnly = (c: Change, collection: string, id: string, fields: string[]) => {
  if (c.kind !== "changed" || c.collection !== collection || c.id !== id) return false;
  for (const k of Object.keys({ ...c.before, ...c.after })) {
    if (fields.includes(k)) continue;
    if (JSON.stringify(c.before[k]) !== JSON.stringify(c.after[k])) return false;
  }
  return true;
};

// Lines as the agent sends them, from stored lines.
export const linesIn = (inv: Invoice) => inv.lines.map((x) => ({ description: x.description, quantity: x.quantity, unit_price: dollars(x.unitPrice) }));

// Do an invoice's lines match what was asked (description ignoring case, quantity, price in dollars)?
export function sameLines(inv: Invoice, want: { description: string; quantity: number; unit_price: number }[]): boolean {
  if (inv.lines.length !== want.length) return false;
  return want.every((w) =>
    inv.lines.some((x) => x.description.trim().toLowerCase() === w.description.toLowerCase() && x.quantity === w.quantity && x.unitPrice === Math.round(w.unit_price * 100)),
  );
}

// Invoices of the end data that weren't there at the start.
export const newInvoices = (g: GradeInput<Ledger>) => added(g, "invoices");
