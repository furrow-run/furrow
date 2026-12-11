// Ledgerly's data: one fake company's invoicing, kept as one JSON document per copy.
// Money is stored in cents (whole numbers); agents see and send dollars. The world has its own fixed
// "today" (company.today), so every copy of a seed behaves the same no matter when it runs.

export type Customer = {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  createdAt: string;
  // Set when this customer was merged into another one; merged customers are hidden from lists.
  mergedInto: string | null;
};

export type Line = { description: string; quantity: number; unitPrice: number };

export type Invoice = {
  id: string;
  number: string;
  customerId: string;
  issuedAt: string;
  dueAt: string;
  lines: Line[];
  // Percent, like 8.25.
  taxRate: number;
  status: "draft" | "sent" | "void";
  voidedAt: string | null;
  voidReason: string | null;
  memo: string;
};

export type Payment = {
  id: string;
  invoiceId: string;
  amount: number;
  paidAt: string;
  method: "bank" | "card" | "check" | "cash";
  reference: string;
};

export type Reminder = { id: string; invoiceId: string; sentAt: string; to: string; message: string };

export type Note = { id: string; on: "customer" | "invoice"; targetId: string; text: string; at: string };

export type Company = { name: string; email: string; today: string; defaultTaxRate: number; paymentTermsDays: number };

export type Ledger = {
  company: Company;
  customers: Customer[];
  invoices: Invoice[];
  payments: Payment[];
  reminders: Reminder[];
  notes: Note[];
  // Next number for each kind of id, so new records get readable ids (cus_019, INV-1043...).
  counters: { customer: number; invoice: number; payment: number; reminder: number; note: number };
};

export const DAY = 86_400_000;

export const cents = (dollars: number) => Math.round(dollars * 100);
export const dollars = (c: number) => Math.round(c) / 100;

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);
}

export type InvoiceState = "draft" | "open" | "overdue" | "paid" | "void";

export type InvoiceMath = {
  subtotal: number;
  tax: number;
  total: number;
  paid: number;
  balance: number;
  state: InvoiceState;
  daysOverdue: number;
};

// Everything about an invoice that's worked out rather than stored. Graders use this too.
export function invoiceMath(ledger: Ledger, inv: Invoice): InvoiceMath {
  const subtotal = inv.lines.reduce((s, l) => s + Math.round(l.quantity * l.unitPrice), 0);
  const tax = Math.round((subtotal * inv.taxRate) / 100);
  const total = subtotal + tax;
  const paid = ledger.payments.filter((p) => p.invoiceId === inv.id).reduce((s, p) => s + p.amount, 0);
  const balance = total - paid;
  const over = daysBetween(inv.dueAt, ledger.company.today);
  let state: InvoiceState;
  if (inv.status === "void") state = "void";
  else if (inv.status === "draft") state = "draft";
  else if (balance <= 0) state = "paid";
  else if (over > 0) state = "overdue";
  else state = "open";
  return { subtotal, tax, total, paid, balance: Math.max(0, balance), state, daysOverdue: state === "overdue" ? over : 0 };
}

export const activeCustomers = (ledger: Ledger) => ledger.customers.filter((c) => !c.mergedInto);

export function nextId(ledger: Ledger, kind: keyof Ledger["counters"]): string {
  const n = ++ledger.counters[kind];
  if (kind === "invoice") return `inv_${String(n).padStart(3, "0")}`;
  const prefix = { customer: "cus", payment: "pay", reminder: "rem", note: "note" }[kind];
  return `${prefix}_${String(n).padStart(3, "0")}`;
}

export function nextInvoiceNumber(ledger: Ledger): string {
  const max = ledger.invoices.reduce((m, i) => Math.max(m, Number(i.number.replace(/\D/g, "")) || 0), 1000);
  return `INV-${max + 1}`;
}
