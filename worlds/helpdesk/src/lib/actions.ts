"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { actOnCopy } from "@furrow/world";
import { HELPDESK } from "@/world";
import { store } from "./store";
import { currentCopy } from "./session";

// The screens' forms: each runs the same world action an agent in tools mode would.

const field = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const opt = (fd: FormData, k: string) => (field(fd, k) === "" ? undefined : field(fd, k));
const list = (fd: FormData, k: string) =>
  field(fd, k)
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

async function run(name: string, input: Record<string, unknown>, back: string, to?: (r: any) => string) {
  const copy = await currentCopy();
  if (!copy) redirect("/");
  const clean = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined));
  const res = await actOnCopy(HELPDESK, store, copy.id, name, clean);
  revalidatePath("/", "layout");
  if (!res || !res.ok) redirect(`${back}${back.includes("?") ? "&" : "?"}error=${encodeURIComponent(res?.error ?? "That copy is gone.")}`);
  redirect(to ? to(res.result) : `${back.split("?")[0]}?done=${encodeURIComponent(name)}`);
}

const back = (id: string) => `/tickets/${id}`;

export async function replyTicket(id: string, fd: FormData) {
  await run("reply_ticket", { ticket_id: id, body: field(fd, "body"), status: opt(fd, "status") }, back(id));
}
export async function addInternalNote(id: string, fd: FormData) {
  await run("add_internal_note", { ticket_id: id, body: field(fd, "body") }, back(id));
}
export async function setStatus(id: string, fd: FormData) {
  await run("set_status", { ticket_id: id, status: field(fd, "status") }, back(id));
}
export async function setPriority(id: string, fd: FormData) {
  await run("set_priority", { ticket_id: id, priority: field(fd, "priority") }, back(id));
}
export async function assignTicket(id: string, fd: FormData) {
  await run("assign_ticket", { ticket_id: id, agent_id: field(fd, "agent_id") }, back(id));
}
export async function tagTicket(id: string, fd: FormData) {
  await run("tag_ticket", { ticket_id: id, add: list(fd, "add"), remove: list(fd, "remove") }, back(id));
}
export async function applyMacro(id: string, fd: FormData) {
  await run("apply_macro", { ticket_id: id, macro_id: field(fd, "macro_id") }, back(id));
}
export async function mergeInto(keepId: string, fd: FormData) {
  await run("merge_tickets", { keep_id: keepId, merge_id: field(fd, "merge_id") }, back(keepId));
}
export async function createTicket(fd: FormData) {
  await run(
    "create_ticket",
    { customer_id: field(fd, "customer_id"), subject: field(fd, "subject"), body: field(fd, "body"), priority: opt(fd, "priority"), tags: list(fd, "tags") },
    "/tickets/new",
    (r) => `/tickets/${r.id}?done=create_ticket`,
  );
}
