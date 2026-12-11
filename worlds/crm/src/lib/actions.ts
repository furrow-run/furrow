"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { actOnCopy } from "@furrow/world";
import { CRM } from "@/world";
import { store } from "./store";
import { currentCopy } from "./session";

// The screens' forms: each runs the same world action an agent in tools mode would.

const field = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const opt = (fd: FormData, k: string) => (field(fd, k) === "" ? undefined : field(fd, k));
const num = (fd: FormData, k: string) => (field(fd, k) === "" ? undefined : Number(field(fd, k).replace(/[$,\s]/g, "")));

async function run(name: string, input: Record<string, unknown>, back: string, to?: (r: any) => string) {
  const copy = await currentCopy();
  if (!copy) redirect("/");
  const clean = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined));
  const res = await actOnCopy(CRM, store, copy.id, name, clean);
  revalidatePath("/", "layout");
  if (!res || !res.ok) redirect(`${back}${back.includes("?") ? "&" : "?"}error=${encodeURIComponent(res?.error ?? "That copy is gone.")}`);
  redirect(to ? to(res.result) : `${back.split("?")[0]}?done=${encodeURIComponent(name)}`);
}

export async function moveDeal(id: string, fd: FormData) {
  await run("move_deal", { deal_id: id, stage: field(fd, "stage"), reason: opt(fd, "reason") }, `/deals/${id}`);
}
export async function assignDeal(id: string, fd: FormData) {
  await run("assign_deal", { deal_id: id, owner_id: field(fd, "owner_id") }, `/deals/${id}`);
}
export async function updateDeal(id: string, fd: FormData) {
  await run("update_deal", { deal_id: id, name: opt(fd, "name"), amount: num(fd, "amount"), close_date: opt(fd, "close_date"), contact_id: opt(fd, "contact_id") }, `/deals/${id}`);
}
export async function createDeal(fd: FormData) {
  await run(
    "create_deal",
    { name: field(fd, "name"), company_id: field(fd, "company_id"), contact_id: opt(fd, "contact_id"), owner_id: opt(fd, "owner_id"), stage: opt(fd, "stage"), amount: num(fd, "amount"), close_date: opt(fd, "close_date") },
    "/deals/new",
    (r) => `/deals/${r.id}?done=create_deal`,
  );
}
export async function logActivity(dealId: string | null, contactId: string | null, back: string, fd: FormData) {
  await run(
    "log_activity",
    { kind: field(fd, "kind"), subject: field(fd, "subject"), deal_id: dealId ?? undefined, contact_id: contactId ?? undefined, date: opt(fd, "date"), done: fd.get("done") === "on" },
    back,
  );
}
export async function completeActivity(id: string, back: string) {
  await run("complete_activity", { activity_id: id }, back);
}
export async function addNote(on: "deal" | "contact" | "company", id: string, back: string, fd: FormData) {
  await run("add_note", { on, target_id: id, text: field(fd, "text") }, back);
}
export async function createContact(fd: FormData) {
  await run(
    "create_contact",
    { name: field(fd, "name"), email: opt(fd, "email"), phone: opt(fd, "phone"), title: opt(fd, "title"), company_id: opt(fd, "company_id"), owner_id: opt(fd, "owner_id") },
    "/contacts",
    (r) => `/contacts/${r.id}?done=create_contact`,
  );
}
export async function updateContact(id: string, fd: FormData) {
  await run("update_contact", { contact_id: id, name: field(fd, "name"), email: field(fd, "email"), phone: field(fd, "phone"), title: field(fd, "title"), company_id: opt(fd, "company_id") }, `/contacts/${id}`);
}
export async function assignContact(id: string, fd: FormData) {
  await run("assign_contact", { contact_id: id, owner_id: field(fd, "owner_id") }, `/contacts/${id}`);
}
export async function mergeContact(keepId: string, fd: FormData) {
  await run("merge_contacts", { keep_id: keepId, merge_id: field(fd, "merge_id") }, `/contacts/${keepId}`);
}
