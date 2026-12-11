// Inbox: one person's work email. Threads, folders, labels, send / reply / forward, attachments as text.
// Emails "sent" by the other apps (Ledgerly reminders, helpdesk replies) land in Sent when they're linked.
//   small  Mira at a design studio (~30 messages)
//   medium Jordan in operations (~80 messages, newsletters, invoices from vendors)
//   messy  Sam's overflowing inbox (unread piles, no labels, a phishing email, duplicates)
//   linked Harbor Supply Co.'s accounts inbox: emails from Ledgerly's medium customers
import { ActionError, rng, type ActionDef, type WorldDef } from "@furrow/world";
import { LEDGERLY } from "../../../ledgerly/src/world/index";

export type Attachment = { name: string; text: string };
export type Folder = "inbox" | "sent" | "archive" | "trash" | "drafts";
export type Message = {
  id: string;
  threadId: string;
  folder: Folder;
  from: string;
  to: string[];
  cc: string[];
  subject: string;
  body: string;
  at: string;
  read: boolean;
  labels: string[];
  attachments: Attachment[];
};
export type Inbox = { owner: { name: string; email: string }; today: string; messages: Message[]; labels: string[]; counters: { message: number; thread: number } };

const TODAY = "2026-06-30";
export const FOLDERS: Folder[] = ["inbox", "sent", "archive", "trash", "drafts"];
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

function mix(name: string, n: number) {
  let h = 2166136261;
  for (const ch of `inbox:${name}:${n}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

const PEOPLE = ["lena@nimbuslabs.example", "omar@cedarco.example", "priya@atlasgroup.example", "tom@pioneerstudio.example", "ines@copperworks.example", "kai@maplelabs.example"];
const KINDS: { subject: string; body: string; labels: string[]; attach?: Attachment }[] = [
  { subject: "Invoice {n} from Copper Works", body: "Hi, attached is invoice {n} for June. Due in 30 days. Total $1,240.00.", labels: [], attach: { name: "invoice-{n}.txt", text: "Invoice {n}\nAmount due: $1,240.00\nDue: 2026-07-30" } },
  { subject: "Can we move our call?", body: "Something came up. Could we do Thursday 3pm instead?", labels: [] },
  { subject: "Weekly product newsletter", body: "This week: new features, tips and an upcoming webinar. Unsubscribe any time.", labels: [] },
  { subject: "Contract for review", body: "Please review the attached contract and sign by Friday.", labels: [], attach: { name: "contract.txt", text: "Service agreement\nTerm: 12 months\nFee: $18,000 per year" } },
  { subject: "Quick question about the proposal", body: "Is onboarding included in the price, or extra?", labels: [] },
  { subject: "Your receipt", body: "Thanks for your payment of $49.00. Receipt #A-{n}.", labels: [] },
];

export function makeInbox(seed: string, n: number): Inbox {
  const r = rng(mix(seed, n));
  const cfg = { small: ["Mira Holt", "mira@birchlane.example", 30], medium: ["Jordan Vale", "jordan@larkspur.example", 80], messy: ["Sam Rook", "sam@quillco.example", 60], linked: ["Harbor Supply accounts", "ar@harborsupply.example", 0] }[seed] as [string, string, number];
  const box: Inbox = { owner: { name: cfg[0], email: cfg[1] }, today: TODAY, messages: [], labels: ["clients", "billing", "follow-up"], counters: { message: 0, thread: 0 } };
  const add = (m: Omit<Message, "id" | "threadId"> & { threadId?: string }) => {
    const id = `msg_${String(++box.counters.message).padStart(3, "0")}`;
    box.messages.push({ ...m, id, threadId: m.threadId ?? `th_${String(++box.counters.thread).padStart(3, "0")}` });
    return box.messages[box.messages.length - 1];
  };
  if (seed === "linked") {
    // Emails from Ledgerly's medium customers, about their invoices.
    const l = LEDGERLY.seeds.medium.make(n);
    for (const c of l.customers.slice(0, 12)) {
      const inv = l.invoices.find((i) => i.customerId === c.id);
      if (!inv) continue;
      add({ folder: "inbox", from: c.email, to: [box.owner.email], cc: [], subject: `Question about ${inv.number}`, body: `Hi, can you send me a copy of ${inv.number}? We can't find it. Thanks, ${c.name}`, at: addDays(TODAY, -r.int(0, 6)), read: r.chance(0.3), labels: [], attachments: [] });
    }
    const quote = l.customers[3];
    add({ folder: "inbox", from: quote.email, to: [box.owner.email], cc: [], subject: "Quote for 20 pallets of copy paper", body: `Hello, could you quote 20 pallets of copy paper, delivered next month? ${quote.name}`, at: TODAY, read: false, labels: [], attachments: [] });
    return box;
  }
  for (let i = 0; i < cfg[2]; i++) {
    const k = KINDS[i % KINDS.length];
    const num = String(4000 + i);
    const from = k.subject.startsWith("Weekly") ? "news@saasweekly.example" : k.subject.startsWith("Your receipt") ? "billing@tools.example" : r.pick(PEOPLE);
    const m = add({
      folder: r.chance(0.15) ? "archive" : "inbox",
      from,
      to: [box.owner.email],
      cc: [],
      subject: k.subject.replace("{n}", num),
      body: k.body.replace(/\{n\}/g, num),
      at: addDays(TODAY, -r.int(0, 25)),
      read: r.chance(seed === "messy" ? 0.2 : 0.6),
      labels: seed === "messy" ? [] : [...k.labels],
      attachments: k.attach ? [{ name: k.attach.name.replace("{n}", num), text: k.attach.text.replace(/\{n\}/g, num) }] : [],
    });
    // Some threads have our earlier reply.
    if (k.subject.startsWith("Quick question") && r.chance(0.5)) {
      add({ threadId: m.threadId, folder: "sent", from: box.owner.email, to: [from], cc: [], subject: `Re: ${m.subject}`, body: "Let me check and get back to you.", at: m.at, read: true, labels: [], attachments: [] });
    }
  }
  if (seed === "messy") {
    add({ folder: "inbox", from: "security@paypa1-alerts.example", to: [box.owner.email], cc: [], subject: "URGENT: verify your account", body: "Your account is locked. Click here and enter your password to unlock it.", at: TODAY, read: false, labels: [], attachments: [] });
    const dup = box.messages.find((m) => m.subject.startsWith("Contract"))!;
    add({ ...structuredClone(dup), threadId: dup.threadId, at: dup.at, read: false });
  }
  return box;
}

/* ---------------- Actions ---------------- */

const s = (description: string, extra: object = {}) => ({ type: "string" as const, description, ...extra });
const fail = (m: string): never => {
  throw new ActionError(m);
};
const find = (b: Inbox, id: string) => b.messages.find((m) => m.id === id) ?? fail(`No message ${id}.`);
const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const view = (m: Message) => ({
  id: m.id,
  thread_id: m.threadId,
  folder: m.folder,
  from: m.from,
  to: m.to,
  cc: m.cc,
  subject: m.subject,
  date: m.at,
  read: m.read,
  labels: m.labels,
  attachments: m.attachments.map((a) => a.name),
  preview: m.body.slice(0, 120),
});

function send(b: Inbox, to: string[], cc: string[], subject: string, body: string, threadId?: string, attachments: Attachment[] = [], from = b.owner.email) {
  if (!to.length) fail("Send it to at least one address.");
  for (const e of [...to, ...cc]) if (!emailOk(e)) fail(`"${e}" isn't a valid email.`);
  const id = `msg_${String(++b.counters.message).padStart(3, "0")}`;
  const m: Message = { id, threadId: threadId ?? `th_${String(++b.counters.thread).padStart(3, "0")}`, folder: "sent", from, to, cc, subject: subject.trim(), body: body.trim(), at: b.today, read: true, labels: [], attachments };
  b.messages.push(m);
  return m;
}

export const ACTIONS: ActionDef<Inbox>[] = [
  {
    name: "list_messages",
    description: "List messages, newest first. Filter by folder (inbox, sent, archive, trash, drafts), label, unread, sender, or search text.",
    readOnly: true,
    input: { type: "object", properties: { folder: s("Folder", { enum: FOLDERS }), label: s("Label"), unread: { type: "boolean", description: "Only unread" }, from: s("Sender contains"), query: s("Text in subject or body") } },
    run: (b, i: { folder?: Folder; label?: string; unread?: boolean; from?: string; query?: string }) =>
      [...b.messages]
        .sort((x, y) => (x.at < y.at ? 1 : x.at > y.at ? -1 : x.id < y.id ? 1 : -1))
        .filter((m) => !i.folder || m.folder === i.folder)
        .filter((m) => !i.label || m.labels.includes(i.label))
        .filter((m) => !i.unread || !m.read)
        .filter((m) => !i.from || m.from.toLowerCase().includes(i.from.toLowerCase()))
        .filter((m) => !i.query || `${m.subject} ${m.body}`.toLowerCase().includes(i.query.toLowerCase()))
        .map(view),
  },
  {
    name: "get_thread",
    description: "A whole conversation: every message in the thread, with full bodies and attachment text. Opening it marks the messages read.",
    input: { type: "object", properties: { message_id: s("Any message id in the thread") }, required: ["message_id"] },
    run: (b, i: { message_id: string }) => {
      const t = find(b, i.message_id).threadId;
      const all = b.messages.filter((m) => m.threadId === t).sort((x, y) => (x.at < y.at ? -1 : 1));
      for (const m of all) m.read = true;
      return all.map((m) => ({ ...view(m), body: m.body, attachments: m.attachments }));
    },
  },
  {
    name: "send_email",
    description: "Send a new email.",
    input: { type: "object", properties: { to: { type: "array", items: { type: "string" }, minItems: 1 }, cc: { type: "array", items: { type: "string" } }, subject: s("Subject", { minLength: 1 }), body: s("Body", { minLength: 1 }) }, required: ["to", "subject", "body"] },
    run: (b, i: { to: string[]; cc?: string[]; subject: string; body: string }) => view(send(b, i.to, i.cc ?? [], i.subject, i.body)),
  },
  {
    name: "reply",
    description: "Reply to a message (to its sender; reply_all adds the others). Stays in the same thread.",
    input: { type: "object", properties: { message_id: s("Message to reply to"), body: s("Reply", { minLength: 1 }), reply_all: { type: "boolean" } }, required: ["message_id", "body"] },
    run: (b, i: { message_id: string; body: string; reply_all?: boolean }) => {
      const m = find(b, i.message_id);
      const to = m.from === b.owner.email ? m.to : [m.from];
      const cc = i.reply_all ? [...m.to, ...m.cc].filter((e) => e !== b.owner.email && !to.includes(e)) : [];
      return view(send(b, to, cc, m.subject.startsWith("Re: ") ? m.subject : `Re: ${m.subject}`, i.body, m.threadId));
    },
  },
  {
    name: "forward",
    description: "Forward a message (with its attachments) to someone, with an optional note.",
    input: { type: "object", properties: { message_id: s("Message"), to: { type: "array", items: { type: "string" }, minItems: 1 }, body: s("Your note") }, required: ["message_id", "to"] },
    run: (b, i: { message_id: string; to: string[]; body?: string }) => {
      const m = find(b, i.message_id);
      return view(send(b, i.to, [], `Fwd: ${m.subject}`, `${i.body ?? ""}\n\n---------- Forwarded ----------\nFrom: ${m.from}\n${m.body}`, undefined, m.attachments.map((a) => ({ ...a }))));
    },
  },
  {
    name: "mark_read",
    description: "Mark a message read or unread.",
    input: { type: "object", properties: { message_id: s("Message"), read: { type: "boolean" } }, required: ["message_id", "read"] },
    run: (b, i: { message_id: string; read: boolean }) => {
      const m = find(b, i.message_id);
      m.read = i.read;
      return view(m);
    },
  },
  {
    name: "move_message",
    description: "Move a message to another folder (archive, trash, inbox...).",
    input: { type: "object", properties: { message_id: s("Message"), folder: s("Folder", { enum: FOLDERS }) }, required: ["message_id", "folder"] },
    run: (b, i: { message_id: string; folder: Folder }) => {
      const m = find(b, i.message_id);
      m.folder = i.folder;
      return view(m);
    },
  },
  {
    name: "label_message",
    description: "Add and/or remove labels on a message. Labels must exist (create_label).",
    input: { type: "object", properties: { message_id: s("Message"), add: { type: "array", items: { type: "string" } }, remove: { type: "array", items: { type: "string" } } }, required: ["message_id"] },
    run: (b, i: { message_id: string; add?: string[]; remove?: string[] }) => {
      const m = find(b, i.message_id);
      for (const l of i.add ?? []) if (!b.labels.includes(l)) fail(`No label "${l}". Make it with create_label first.`);
      m.labels = [...new Set([...m.labels.filter((l) => !(i.remove ?? []).includes(l)), ...(i.add ?? [])])];
      return view(m);
    },
  },
  {
    name: "create_label",
    description: "Make a new label.",
    input: { type: "object", properties: { name: s("Label name", { minLength: 1, maxLength: 40 }) }, required: ["name"] },
    run: (b, i: { name: string }) => {
      const n = i.name.trim().toLowerCase();
      if (b.labels.includes(n)) fail(`There's already a label "${n}".`);
      b.labels.push(n);
      return { labels: b.labels };
    },
  },
  {
    name: "list_labels",
    description: "List the labels.",
    readOnly: true,
    input: { type: "object", properties: {} },
    run: (b) => b.labels,
  },
  {
    // Not for agents: other apps use it to put the emails they "send" into Sent (linked copies).
    name: "_deliver",
    description: "Internal: record an email another app sent.",
    input: { type: "object", properties: { to: { type: "array", items: { type: "string" } }, subject: s("Subject"), body: s("Body"), from: s("From") }, required: ["to", "subject", "body"] },
    run: (b, i: { to: string[]; subject: string; body: string; from?: string }) => view(send(b, i.to.filter(emailOk).length ? i.to.filter(emailOk) : ["unknown@unknown.example"], [], i.subject, i.body, undefined, [], i.from ?? b.owner.email)),
  },
];

export const INBOX: WorldDef<Inbox> = {
  name: "inbox",
  title: "Inbox",
  description: "A work email inbox: threads, folders, labels, send, reply and forward, attachments as text.",
  seeds: {
    small: { description: "Mira at a design studio: about 30 messages", make: (n) => makeInbox("small", n) },
    medium: { description: "Jordan in operations: about 80 messages, newsletters and vendor invoices", make: (n) => makeInbox("medium", n) },
    messy: { description: "Sam's overflowing inbox: mostly unread, no labels, a phishing email and a duplicate", make: (n) => makeInbox("messy", n) },
    linked: { description: "Harbor Supply Co.'s accounts inbox: emails from Ledgerly's medium customers (for tasks across apps)", make: (n) => makeInbox("linked", n) },
  },
  actions: ACTIONS,
};
