"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { actOnCopy } from "@furrow/world";
import { INBOX } from "@/world";
import { store } from "./store";
import { currentCopy } from "./session";

// The screens' forms: each runs the same world action an agent in tools mode would.

const field = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const emails = (fd: FormData, k: string) =>
  field(fd, k)
    .split(/[,;\s]+/)
    .map((x) => x.trim())
    .filter(Boolean);

async function run(name: string, input: Record<string, unknown>, back: string, to?: (r: any) => string) {
  const copy = await currentCopy();
  if (!copy) redirect("/");
  const clean = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined));
  const res = await actOnCopy(INBOX, store, copy.id, name, clean);
  revalidatePath("/", "layout");
  if (!res || !res.ok) redirect(`${back}${back.includes("?") ? "&" : "?"}error=${encodeURIComponent(res?.error ?? "That copy is gone.")}`);
  redirect(to ? to(res.result) : `${back.split("?")[0]}?done=${encodeURIComponent(name)}`);
}

const back = (id: string) => `/messages/${id}`;

export async function sendEmail(fd: FormData) {
  await run("send_email", { to: emails(fd, "to"), cc: emails(fd, "cc"), subject: field(fd, "subject"), body: field(fd, "body") }, "/compose", (r) => `/messages/${r.id}?done=send_email`);
}
export async function reply(id: string, fd: FormData) {
  await run("reply", { message_id: id, body: field(fd, "body"), reply_all: fd.get("reply_all") === "on" }, back(id));
}
export async function forward(id: string, fd: FormData) {
  await run("forward", { message_id: id, to: emails(fd, "to"), body: field(fd, "body") || undefined }, back(id));
}
export async function markUnread(id: string) {
  await run("mark_read", { message_id: id, read: false }, "/", () => "/?done=mark_unread");
}
export async function moveMessage(id: string, fd: FormData) {
  await run("move_message", { message_id: id, folder: field(fd, "folder") }, back(id));
}
export async function labelMessage(id: string, fd: FormData) {
  const add = field(fd, "add");
  const remove = field(fd, "remove");
  await run("label_message", { message_id: id, add: add ? [add] : [], remove: remove ? [remove] : [] }, back(id));
}
export async function createLabel(fd: FormData) {
  await run("create_label", { name: field(fd, "name") }, "/", () => "/?done=create_label");
}
