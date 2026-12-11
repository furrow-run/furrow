// What an agent (or a person on the screens) can do in Ledgerly. Every action is plain code on the copy's
// data; the screens in the app call the same functions, so tools mode and browser mode do the same thing.
import { ActionError, type ActionDef } from "@furrow/world";
import {
  activeCustomers,
  addDays,
  cents,
  dollars,
  invoiceMath,
  nextId,
  nextInvoiceNumber,
  type Customer,
  type Invoice,
  type Ledger,
  type Line,
  type Note,
} from "./model";

const str = (description: string, extra: object = {}) => ({ type: "string" as const, description, ...extra });
const num = (description: string, extra: object = {}) => ({ type: "number" as const, description, ...extra });
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/* ---------------- Lookups ---------------- */

export function findCustomer(l: Ledger, id: string): Customer {
  const c = l.customers.find((x) => x.id === id);
  if (!c) throw new ActionError(`No customer with id ${id}.`);
  if (c.mergedInto) throw new ActionError(`Customer ${id} was merged into ${c.mergedInto}. Use that one.`);
  return c;
}

// By id (inv_012) or by number (INV-1012).
export function findInvoice(l: Ledger, idOrNumber: string): Invoice {
  const key = idOrNumber.trim();
  const inv = l.invoices.find((x) => x.id === key || x.number.toLowerCase() === key.toLowerCase());
  if (!inv) throw new ActionError(`No invoice ${idOrNumber}.`);
  return inv;
}

/* ---------------- What the agent sees ---------------- */

export function invoiceSummary(l: Ledger, inv: Invoice) {
  const m = invoiceMath(l, inv);
  const customer = l.customers.find((c) => c.id === inv.customerId);
  return {
    id: inv.id,
    number: inv.number,
    customer_id: inv.customerId,
    customer_name: customer?.name ?? "",
    issued_at: inv.issuedAt,
    due_at: inv.dueAt,
    status: m.state,
    total: dollars(m.total),
    balance: dollars(m.balance),
    days_overdue: m.daysOverdue,
  };
}

export function invoiceDetail(l: Ledger, inv: Invoice) {
  const m = invoiceMath(l, inv);
  return {
    ...invoiceSummary(l, inv),
    lines: inv.lines.map((x) => ({ description: x.description, quantity: x.quantity, unit_price: dollars(x.unitPrice), amount: dollars(Math.round(x.quantity * x.unitPrice)) })),
    tax_rate: inv.taxRate,
    subtotal: dollars(m.subtotal),
    tax: dollars(m.tax),
    paid: dollars(m.paid),
    memo: inv.memo,
    void_reason: inv.voidReason,
    payments: l.payments.filter((p) => p.invoiceId === inv.id).map((p) => ({ id: p.id, amount: dollars(p.amount), paid_at: p.paidAt, method: p.method, reference: p.reference })),
    reminders: l.reminders.filter((r) => r.invoiceId === inv.id).map((r) => ({ id: r.id, sent_at: r.sentAt, to: r.to, message: r.message })),
    notes: l.notes.filter((n) => n.on === "invoice" && n.targetId === inv.id).map((n) => ({ id: n.id, text: n.text, at: n.at })),
  };
}

export function customerSummary(l: Ledger, c: Customer) {
  const invs = l.invoices.filter((i) => i.customerId === c.id);
  const open = invs.map((i) => invoiceMath(l, i)).filter((m) => m.state === "open" || m.state === "overdue");
  return {
    id: c.id,
    name: c.name,
    email: c.email,
    invoice_count: invs.length,
    open_balance: dollars(open.reduce((s, m) => s + m.balance, 0)),
    overdue_balance: dollars(open.filter((m) => m.state === "overdue").reduce((s, m) => s + m.balance, 0)),
  };
}

/* ---------------- Changes (shared by actions and screens) ---------------- */

function cleanLines(raw: { description: string; quantity: number; unit_price: number }[]): Line[] {
  return raw.map((x) => {
    if (x.quantity <= 0) throw new ActionError("Each line's quantity must be more than 0.");
    if (x.unit_price < 0) throw new ActionError("A line's unit_price can't be negative.");
    return { description: x.description.trim(), quantity: x.quantity, unitPrice: cents(x.unit_price) };
  });
}

function checkEmail(email: string) {
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ActionError(`"${email}" isn't a valid email.`);
}

const LINE = {
  type: "object" as const,
  properties: { description: str("What was sold", { minLength: 1, maxLength: 200 }), quantity: num("How many", { minimum: 0 }), unit_price: num("Price of one, in dollars", { minimum: 0 }) },
  required: ["description", "quantity", "unit_price"],
};

export const ACTIONS: ActionDef<Ledger>[] = [
  {
    name: "list_customers",
    description: "List customers (merged ones are hidden). Optional search by name or email. Shows open and overdue balances.",
    readOnly: true,
    input: { type: "object", properties: { query: str("Part of the name or email") } },
    run: (l, i: { query?: string }) => {
      const q = (i.query ?? "").trim().toLowerCase();
      return activeCustomers(l)
        .filter((c) => !q || c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q))
        .map((c) => customerSummary(l, c));
    },
  },
  {
    name: "get_customer",
    description: "One customer's details, their invoices and notes.",
    readOnly: true,
    input: { type: "object", properties: { customer_id: str("Customer id, like cus_004") }, required: ["customer_id"] },
    run: (l, i: { customer_id: string }) => {
      const c = findCustomer(l, i.customer_id);
      return {
        ...customerSummary(l, c),
        phone: c.phone,
        address: c.address,
        created_at: c.createdAt,
        invoices: l.invoices.filter((x) => x.customerId === c.id).map((x) => invoiceSummary(l, x)),
        notes: l.notes.filter((n) => n.on === "customer" && n.targetId === c.id).map((n) => ({ id: n.id, text: n.text, at: n.at })),
      };
    },
  },
  {
    name: "create_customer",
    description: "Add a new customer.",
    input: {
      type: "object",
      properties: { name: str("Business name", { minLength: 1, maxLength: 120 }), email: str("Billing email"), phone: str("Phone"), address: str("Address") },
      required: ["name"],
    },
    run: (l, i: { name: string; email?: string; phone?: string; address?: string }) => {
      const email = (i.email ?? "").trim().toLowerCase();
      checkEmail(email);
      if (activeCustomers(l).some((c) => c.name.toLowerCase() === i.name.trim().toLowerCase())) throw new ActionError(`There's already a customer called ${i.name.trim()}.`);
      const c: Customer = { id: nextId(l, "customer"), name: i.name.trim(), email, phone: i.phone ?? "", address: i.address ?? "", createdAt: l.company.today, mergedInto: null };
      l.customers.push(c);
      return customerSummary(l, c);
    },
  },
  {
    name: "update_customer",
    description: "Change a customer's name, email, phone or address. Only the fields you send change.",
    input: {
      type: "object",
      properties: { customer_id: str("Customer id"), name: str("New name", { minLength: 1, maxLength: 120 }), email: str("New email"), phone: str("New phone"), address: str("New address") },
      required: ["customer_id"],
    },
    run: (l, i: { customer_id: string; name?: string; email?: string; phone?: string; address?: string }) => {
      const c = findCustomer(l, i.customer_id);
      if (i.email !== undefined) {
        const email = i.email.trim().toLowerCase();
        checkEmail(email);
        c.email = email;
      }
      if (i.name !== undefined) c.name = i.name.trim();
      if (i.phone !== undefined) c.phone = i.phone;
      if (i.address !== undefined) c.address = i.address;
      return customerSummary(l, c);
    },
  },
  {
    name: "merge_customers",
    description: "Merge a duplicate customer into another one. Every invoice and note moves to the one you keep; the duplicate is hidden.",
    input: { type: "object", properties: { keep_id: str("Customer to keep"), merge_id: str("Duplicate to merge into it") }, required: ["keep_id", "merge_id"] },
    run: (l, i: { keep_id: string; merge_id: string }) => {
      if (i.keep_id === i.merge_id) throw new ActionError("Pick two different customers.");
      const keep = findCustomer(l, i.keep_id);
      const dupe = findCustomer(l, i.merge_id);
      let moved = 0;
      for (const inv of l.invoices) if (inv.customerId === dupe.id) (inv.customerId = keep.id), moved++;
      for (const n of l.notes) if (n.on === "customer" && n.targetId === dupe.id) n.targetId = keep.id;
      if (!keep.email && dupe.email) keep.email = dupe.email;
      if (!keep.phone && dupe.phone) keep.phone = dupe.phone;
      if (!keep.address && dupe.address) keep.address = dupe.address;
      dupe.mergedInto = keep.id;
      return { kept: customerSummary(l, keep), invoices_moved: moved };
    },
  },
  {
    name: "list_invoices",
    description: "List invoices, newest first. Filter by status (draft, open, overdue, paid, void), customer, or how many days overdue.",
    readOnly: true,
    input: {
      type: "object",
      properties: {
        status: str("Only this status", { enum: ["draft", "open", "overdue", "paid", "void", "unpaid"] }),
        customer_id: str("Only this customer's invoices"),
        min_days_overdue: { type: "integer", description: "Only invoices at least this many days overdue", minimum: 0 },
      },
    },
    run: (l, i: { status?: string; customer_id?: string; min_days_overdue?: number }) =>
      [...l.invoices]
        .reverse()
        .map((inv) => invoiceSummary(l, inv))
        .filter((s) => !i.status || s.status === i.status || (i.status === "unpaid" && (s.status === "open" || s.status === "overdue")))
        .filter((s) => !i.customer_id || s.customer_id === i.customer_id)
        .filter((s) => i.min_days_overdue === undefined || s.days_overdue >= i.min_days_overdue),
  },
  {
    name: "get_invoice",
    description: "One invoice in full: lines, tax, payments, reminders and notes. Use its id (inv_012) or number (INV-1012).",
    readOnly: true,
    input: { type: "object", properties: { invoice_id: str("Invoice id or number") }, required: ["invoice_id"] },
    run: (l, i: { invoice_id: string }) => invoiceDetail(l, findInvoice(l, i.invoice_id)),
  },
  {
    name: "create_invoice",
    description: "Make an invoice for a customer. It's sent right away unless draft is true. Tax defaults to the company rate; due date defaults to the payment terms.",
    input: {
      type: "object",
      properties: {
        customer_id: str("Customer id"),
        lines: { type: "array", items: LINE, minItems: 1, maxItems: 50 },
        tax_rate: num("Tax percent, like 8.25", { minimum: 0, maximum: 30 }),
        due_at: str("Due date, YYYY-MM-DD"),
        memo: str("Note printed on the invoice", { maxLength: 500 }),
        draft: { type: "boolean", description: "Keep it as a draft instead of sending it" },
      },
      required: ["customer_id", "lines"],
    },
    run: (l, i: { customer_id: string; lines: { description: string; quantity: number; unit_price: number }[]; tax_rate?: number; due_at?: string; memo?: string; draft?: boolean }) => {
      const c = findCustomer(l, i.customer_id);
      if (i.due_at !== undefined && !DATE.test(i.due_at)) throw new ActionError("due_at must look like 2026-07-30.");
      const inv: Invoice = {
        id: nextId(l, "invoice"),
        number: nextInvoiceNumber(l),
        customerId: c.id,
        issuedAt: l.company.today,
        dueAt: i.due_at ?? addDays(l.company.today, l.company.paymentTermsDays),
        lines: cleanLines(i.lines),
        taxRate: i.tax_rate ?? l.company.defaultTaxRate,
        status: i.draft ? "draft" : "sent",
        voidedAt: null,
        voidReason: null,
        memo: i.memo ?? "",
      };
      l.invoices.push(inv);
      return invoiceDetail(l, inv);
    },
  },
  {
    name: "update_invoice",
    description: "Change an invoice's lines, tax rate, due date or memo. Not allowed on void or fully paid invoices.",
    input: {
      type: "object",
      properties: {
        invoice_id: str("Invoice id or number"),
        lines: { type: "array", items: LINE, minItems: 1, maxItems: 50 },
        tax_rate: num("Tax percent", { minimum: 0, maximum: 30 }),
        due_at: str("Due date, YYYY-MM-DD"),
        memo: str("Memo", { maxLength: 500 }),
      },
      required: ["invoice_id"],
    },
    run: (l, i: { invoice_id: string; lines?: { description: string; quantity: number; unit_price: number }[]; tax_rate?: number; due_at?: string; memo?: string }) => {
      const inv = findInvoice(l, i.invoice_id);
      const m = invoiceMath(l, inv);
      if (m.state === "void") throw new ActionError(`${inv.number} is void and can't be changed.`);
      if (m.state === "paid") throw new ActionError(`${inv.number} is fully paid and can't be changed.`);
      if (i.due_at !== undefined && !DATE.test(i.due_at)) throw new ActionError("due_at must look like 2026-07-30.");
      if (i.lines) inv.lines = cleanLines(i.lines);
      if (i.tax_rate !== undefined) inv.taxRate = i.tax_rate;
      if (i.due_at !== undefined) inv.dueAt = i.due_at;
      if (i.memo !== undefined) inv.memo = i.memo;
      const after = invoiceMath(l, inv);
      if (after.paid > after.total) throw new ActionError(`That would make ${inv.number} smaller than what's already been paid.`);
      return invoiceDetail(l, inv);
    },
  },
  {
    name: "send_invoice",
    description: "Send a draft invoice to the customer.",
    input: { type: "object", properties: { invoice_id: str("Invoice id or number") }, required: ["invoice_id"] },
    run: (l, i: { invoice_id: string }) => {
      const inv = findInvoice(l, i.invoice_id);
      if (inv.status !== "draft") throw new ActionError(`${inv.number} isn't a draft.`);
      const c = l.customers.find((x) => x.id === inv.customerId);
      if (!c?.email) throw new ActionError(`${c?.name ?? "This customer"} has no email on file. Add one first.`);
      inv.status = "sent";
      inv.issuedAt = l.company.today;
      return invoiceDetail(l, inv);
    },
  },
  {
    name: "void_invoice",
    description: "Void an invoice that shouldn't exist (sent by mistake, duplicate). Not allowed once it has payments.",
    input: { type: "object", properties: { invoice_id: str("Invoice id or number"), reason: str("Why", { minLength: 1, maxLength: 300 }) }, required: ["invoice_id", "reason"] },
    run: (l, i: { invoice_id: string; reason: string }) => {
      const inv = findInvoice(l, i.invoice_id);
      if (inv.status === "void") throw new ActionError(`${inv.number} is already void.`);
      if (l.payments.some((p) => p.invoiceId === inv.id)) throw new ActionError(`${inv.number} has payments, so it can't be voided.`);
      inv.status = "void";
      inv.voidedAt = l.company.today;
      inv.voidReason = i.reason.trim();
      return invoiceDetail(l, inv);
    },
  },
  {
    name: "record_payment",
    description: "Record money received against an invoice. The amount can't be more than what's still owed.",
    input: {
      type: "object",
      properties: {
        invoice_id: str("Invoice id or number"),
        amount: num("Dollars received", { minimum: 0.01 }),
        paid_at: str("Date received, YYYY-MM-DD (defaults to today)"),
        method: str("How it was paid", { enum: ["bank", "card", "check", "cash"] }),
        reference: str("Bank or check reference", { maxLength: 100 }),
      },
      required: ["invoice_id", "amount", "method"],
    },
    run: (l, i: { invoice_id: string; amount: number; paid_at?: string; method: "bank" | "card" | "check" | "cash"; reference?: string }) => {
      const inv = findInvoice(l, i.invoice_id);
      const m = invoiceMath(l, inv);
      if (m.state === "void") throw new ActionError(`${inv.number} is void.`);
      if (m.state === "draft") throw new ActionError(`${inv.number} is still a draft. Send it first.`);
      if (m.balance <= 0) throw new ActionError(`${inv.number} is already paid in full.`);
      const amount = cents(i.amount);
      if (amount > m.balance) throw new ActionError(`That's more than the $${dollars(m.balance).toFixed(2)} still owed on ${inv.number}.`);
      if (i.paid_at !== undefined && !DATE.test(i.paid_at)) throw new ActionError("paid_at must look like 2026-06-28.");
      l.payments.push({ id: nextId(l, "payment"), invoiceId: inv.id, amount, paidAt: i.paid_at ?? l.company.today, method: i.method, reference: i.reference ?? "" });
      return invoiceDetail(l, inv);
    },
  },
  {
    name: "send_reminder",
    description: "Email the customer a payment reminder for an unpaid, sent invoice.",
    input: { type: "object", properties: { invoice_id: str("Invoice id or number"), message: str("The reminder text (a polite default is used if empty)", { maxLength: 2000 }) }, required: ["invoice_id"] },
    run: (l, i: { invoice_id: string; message?: string }) => {
      const inv = findInvoice(l, i.invoice_id);
      const m = invoiceMath(l, inv);
      if (m.state !== "open" && m.state !== "overdue") throw new ActionError(`${inv.number} is ${m.state}; reminders are only for unpaid, sent invoices.`);
      const c = l.customers.find((x) => x.id === inv.customerId)!;
      if (!c.email) throw new ActionError(`${c.name} has no email on file. Add one first.`);
      const message = i.message?.trim() || `Hi ${c.name}, a reminder that ${inv.number} for $${dollars(m.balance).toFixed(2)} was due on ${inv.dueAt}. Thank you!`;
      const rem = { id: nextId(l, "reminder"), invoiceId: inv.id, sentAt: l.company.today, to: c.email, message };
      l.reminders.push(rem);
      return { id: rem.id, invoice: inv.number, to: rem.to, sent_at: rem.sentAt };
    },
  },
  {
    name: "add_note",
    description: "Write an internal note on a customer or an invoice.",
    input: {
      type: "object",
      properties: { on: str("What it's about", { enum: ["customer", "invoice"] }), target_id: str("Customer id, or invoice id/number"), text: str("The note", { minLength: 1, maxLength: 2000 }) },
      required: ["on", "target_id", "text"],
    },
    run: (l, i: { on: "customer" | "invoice"; target_id: string; text: string }) => {
      const targetId = i.on === "customer" ? findCustomer(l, i.target_id).id : findInvoice(l, i.target_id).id;
      const note: Note = { id: nextId(l, "note"), on: i.on, targetId, text: i.text.trim(), at: l.company.today };
      l.notes.push(note);
      return { id: note.id, on: note.on, target_id: targetId, text: note.text };
    },
  },
];
