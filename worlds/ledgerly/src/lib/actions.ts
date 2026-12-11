"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { actOnCopy } from "@furrow/world";
import { LEDGERLY } from "@/world";
import { store } from "./store";
import { currentCopy } from "./session";

// The screens' forms. Every form runs the same world action an agent in tools mode would, on the copy the
// browser is signed in to, so both modes do exactly the same thing.

const field = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const opt = (fd: FormData, k: string) => (field(fd, k) === "" ? undefined : field(fd, k));
const num = (fd: FormData, k: string) => (field(fd, k) === "" ? undefined : Number(field(fd, k).replace(/[$,\s]/g, "")));

// Runs the action, then goes to `to` (or back to `back` with the error shown).
async function run(name: string, input: Record<string, unknown>, back: string, to?: (result: any) => string) {
  const copy = await currentCopy();
  if (!copy) redirect("/");
  const clean = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined));
  const res = await actOnCopy(LEDGERLY, store, copy.id, name, clean);
  revalidatePath("/", "layout");
  if (!res || !res.ok) redirect(`${back}${back.includes("?") ? "&" : "?"}error=${encodeURIComponent(res?.error ?? "That copy is gone.")}`);
  redirect(to ? to(res.result) : `${back.split("?")[0]}?done=${encodeURIComponent(name)}`);
}

// Invoice lines come from rows named line_desc_0, line_qty_0, line_price_0, ...
function lines(fd: FormData) {
  const out: { description: string; quantity: number; unit_price: number }[] = [];
  for (let i = 0; i < 20; i++) {
    const description = field(fd, `line_desc_${i}`);
    if (!description) continue;
    out.push({ description, quantity: Number(field(fd, `line_qty_${i}`) || 1), unit_price: Number(field(fd, `line_price_${i}`).replace(/[$,\s]/g, "") || 0) });
  }
  return out;
}

export async function createCustomer(fd: FormData) {
  await run("create_customer", { name: field(fd, "name"), email: opt(fd, "email"), phone: opt(fd, "phone"), address: opt(fd, "address") }, "/customers", (r) => `/customers/${r.id}?done=create_customer`);
}

export async function updateCustomer(id: string, fd: FormData) {
  await run("update_customer", { customer_id: id, name: field(fd, "name"), email: field(fd, "email"), phone: field(fd, "phone"), address: field(fd, "address") }, `/customers/${id}`);
}

export async function mergeCustomer(keepId: string, fd: FormData) {
  await run("merge_customers", { keep_id: keepId, merge_id: field(fd, "merge_id") }, `/customers/${keepId}`);
}

export async function addNote(on: "customer" | "invoice", id: string, back: string, fd: FormData) {
  await run("add_note", { on, target_id: id, text: field(fd, "text") }, back);
}

export async function createInvoice(fd: FormData) {
  await run(
    "create_invoice",
    { customer_id: field(fd, "customer_id"), lines: lines(fd), tax_rate: num(fd, "tax_rate"), due_at: opt(fd, "due_at"), memo: opt(fd, "memo"), draft: fd.get("draft") === "on" },
    "/invoices/new",
    (r) => `/invoices/${r.id}?done=create_invoice`,
  );
}

export async function updateInvoice(id: string, fd: FormData) {
  await run("update_invoice", { invoice_id: id, lines: lines(fd), tax_rate: num(fd, "tax_rate"), due_at: opt(fd, "due_at"), memo: field(fd, "memo") }, `/invoices/${id}`);
}

export async function sendInvoice(id: string) {
  await run("send_invoice", { invoice_id: id }, `/invoices/${id}`);
}

export async function voidInvoice(id: string, fd: FormData) {
  await run("void_invoice", { invoice_id: id, reason: field(fd, "reason") }, `/invoices/${id}`);
}

export async function recordPayment(id: string, fd: FormData) {
  await run("record_payment", { invoice_id: id, amount: num(fd, "amount"), method: field(fd, "method"), paid_at: opt(fd, "paid_at"), reference: opt(fd, "reference") }, `/invoices/${id}`);
}

export async function sendReminder(id: string, fd: FormData) {
  await run("send_reminder", { invoice_id: id, message: opt(fd, "message") }, `/invoices/${id}`);
}
