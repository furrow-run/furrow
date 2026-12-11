// Helpdesk: a support team's tickets. One JSON document per copy; a fixed "today" (org.today).
//   small  Harbor Supply Co. support (3 agents, ~24 tickets)
//   medium Larkspur Software support (6 agents, ~70 tickets, SLAs breached)
//   messy  Quill & Co. support (duplicate tickets, untagged, unassigned, wrong priorities)
//   linked Harbor Supply Co.: the same customers as Ledgerly's "medium" company and the Inbox's "linked" one
import { ActionError, rng, type ActionDef, type WorldDef } from "@furrow/world";
import { LEDGERLY } from "../../../ledgerly/src/world/index";

export type Agent = { id: string; name: string; email: string; team: "billing" | "tech" | "general" };
export type Customer = { id: string; name: string; email: string; company: string; plan: "free" | "pro" | "enterprise" };
export type Msg = { id: string; from: "customer" | "agent"; authorId: string | null; body: string; at: string; internal: boolean };
export type Status = "new" | "open" | "pending" | "solved" | "closed";
export type Priority = "low" | "normal" | "high" | "urgent";
export type Ticket = {
  id: string;
  number: string;
  customerId: string;
  subject: string;
  status: Status;
  priority: Priority;
  tags: string[];
  assigneeId: string | null;
  createdAt: string;
  dueAt: string;
  messages: Msg[];
  mergedInto: string | null;
};
export type Macro = { id: string; name: string; body: string; setStatus: Status | null; addTags: string[] };
export type Helpdesk = {
  org: { name: string; today: string };
  agents: Agent[];
  customers: Customer[];
  tickets: Ticket[];
  macros: Macro[];
  counters: { ticket: number; message: number; customer: number };
};

const TODAY = "2026-06-30";
export const STATUSES: Status[] = ["new", "open", "pending", "solved", "closed"];
export const PRIORITIES: Priority[] = ["low", "normal", "high", "urgent"];
export const OPEN: Status[] = ["new", "open", "pending"];
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const isOpen = (t: Ticket) => OPEN.includes(t.status) && !t.mergedInto;
// Past its due date and still not solved.
export const breached = (h: Helpdesk, t: Ticket) => isOpen(t) && t.dueAt < h.org.today;
const SLA: Record<Priority, number> = { urgent: 1, high: 2, normal: 4, low: 7 };

/* ---------------- Seeds ---------------- */

const SUBJECTS: [string, string, string[], Priority][] = [
  ["Charged twice for {inv}", "I was charged twice for invoice {inv}. Please refund one of them.", ["billing", "refund"], "high"],
  ["Can't log in", "I keep getting 'wrong password' even after resetting it.", ["login"], "normal"],
  ["Invoice {inv} has the wrong address", "The billing address on {inv} is our old office. Can you fix it?", ["billing"], "low"],
  ["Export is broken", "CSV export gives an empty file since yesterday.", ["bug"], "high"],
  ["How do I add a user?", "We hired someone. How do I give them access?", ["how-to"], "low"],
  ["Site is down for us", "Nothing loads, our whole team is blocked!", ["outage"], "urgent"],
  ["Cancel my plan", "Please cancel our subscription at the end of the month.", ["cancel"], "normal"],
  ["Discount for nonprofits?", "Do you have a nonprofit discount?", ["sales"], "low"],
  ["Payment failed", "Our card was declined but the bank says it's fine.", ["billing"], "high"],
  ["Feature request: dark mode", "Would love a dark mode.", ["feedback"], "low"],
];
const FIRST = ["Ana", "Bo", "Cleo", "Dev", "Eve", "Finn", "Gia", "Hal", "Ines", "Jon", "Kai", "Lia", "Max", "Nia", "Oli", "Pat"];
const LAST = ["Moss", "Hale", "Reid", "Cole", "Lane", "Pike", "Shaw", "Ford", "Wade", "Lund"];

function mix(name: string, n: number) {
  let h = 2166136261;
  for (const ch of `helpdesk:${name}:${n}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function makeHelpdesk(seed: string, n: number): Helpdesk {
  const r = rng(mix(seed, n));
  const cfg = {
    small: { org: "Harbor Supply Co. support", agents: 3, customers: 10, tickets: 24 },
    medium: { org: "Larkspur Software support", agents: 6, customers: 30, tickets: 70 },
    messy: { org: "Quill & Co. support", agents: 4, customers: 18, tickets: 40 },
    linked: { org: "Harbor Supply Co. support", agents: 3, customers: 0, tickets: 20 },
  }[seed]!;
  const h: Helpdesk = { org: { name: cfg.org, today: TODAY }, agents: [], customers: [], tickets: [], macros: [], counters: { ticket: 0, message: 0, customer: 0 } };
  const teams: Agent["team"][] = ["billing", "tech", "general"];
  for (let i = 0; i < cfg.agents; i++) {
    const name = `${FIRST[(i * 5 + n) % FIRST.length]} ${LAST[(i * 3 + n) % LAST.length]}`;
    h.agents.push({ id: `ag_${i + 1}`, name, email: `${name.split(" ")[0].toLowerCase()}@support.example`, team: teams[i % 3] });
  }
  // Customers: for "linked", the very same customers as Ledgerly's medium company (same names and emails).
  if (seed === "linked") {
    const l = LEDGERLY.seeds.medium.make(n);
    for (const c of l.customers) h.customers.push({ id: `cu_${String(++h.counters.customer).padStart(3, "0")}`, name: c.name, email: c.email, company: c.name, plan: r.pick(["pro", "enterprise"] as const) });
  } else {
    for (let i = 0; i < cfg.customers; i++) {
      const name = `${r.pick(FIRST)} ${r.pick(LAST)}`;
      const company = `${r.pick(["Nimbus", "Cedar", "Atlas", "Pioneer", "Copper", "Maple", "Summit", "Harbor"])} ${r.pick(["Labs", "Co", "Group", "Studio", "Works"])}`;
      h.customers.push({ id: `cu_${String(++h.counters.customer).padStart(3, "0")}`, name, email: `${name.split(" ")[0].toLowerCase()}@${company.toLowerCase().replace(/[^a-z]/g, "")}.example`, company, plan: r.pick(["free", "pro", "pro", "enterprise"] as const) });
    }
  }
  // Linked: tickets that mention an invoice name a real invoice of that customer in Ledgerly.
  const ledger = seed === "linked" ? LEDGERLY.seeds.medium.make(n) : null;
  const invoiceOf = (email: string) => {
    const lc = ledger?.customers.find((c) => c.email === email);
    return lc ? ledger!.invoices.find((x) => x.customerId === lc.id)?.number : undefined;
  };
  for (let i = 0; i < cfg.tickets; i++) {
    const [subj, body, tags, priority] = SUBJECTS[i % SUBJECTS.length];
    const customer = h.customers[(i * 7) % h.customers.length];
    const inv = invoiceOf(customer.email) ?? `INV-${1000 + r.int(1, 99)}`;
    const createdAt = addDays(TODAY, -r.int(0, 20));
    const status = r.pick(["new", "open", "open", "pending", "solved", "closed"] as const);
    const t: Ticket = {
      id: `tk_${String(++h.counters.ticket).padStart(3, "0")}`,
      number: `#${1000 + h.counters.ticket}`,
      customerId: customer.id,
      subject: subj.replace("{inv}", inv),
      status,
      priority,
      tags: [...tags],
      assigneeId: status === "new" ? null : r.pick(h.agents).id,
      createdAt,
      dueAt: addDays(createdAt, SLA[priority]),
      messages: [{ id: `m_${++h.counters.message}`, from: "customer", authorId: null, body: body.replace("{inv}", inv), at: createdAt, internal: false }],
      mergedInto: null,
    };
    if (status !== "new") t.messages.push({ id: `m_${++h.counters.message}`, from: "agent", authorId: t.assigneeId, body: "Thanks, we're looking into it.", at: addDays(createdAt, 1) > TODAY ? TODAY : addDays(createdAt, 1), internal: false });
    h.tickets.push(t);
  }
  h.macros = [
    { id: "mc_refund", name: "Refund issued", body: "We've refunded the duplicate charge. It shows up in 3-5 business days.", setStatus: "solved", addTags: ["refunded"] },
    { id: "mc_login", name: "Password reset steps", body: "Please use 'Forgot password' on the sign-in page, then check your spam folder for the email.", setStatus: "pending", addTags: [] },
    { id: "mc_outage", name: "Known outage", body: "We're aware of the outage and working on it. We'll update you within the hour.", setStatus: "pending", addTags: ["outage"] },
    { id: "mc_cancel", name: "Cancellation confirmed", body: "Your plan will be cancelled at the end of this billing month.", setStatus: "solved", addTags: ["cancelled"] },
  ];
  if (seed === "messy") {
    // Duplicate tickets: the same customer wrote twice about the same thing.
    for (const t of h.tickets.filter((x) => isOpen(x)).slice(0, 3)) {
      h.tickets.push({ ...structuredClone(t), id: `tk_${String(++h.counters.ticket).padStart(3, "0")}`, number: `#${1000 + h.counters.ticket}`, createdAt: addDays(t.createdAt, 1) > TODAY ? TODAY : addDays(t.createdAt, 1), status: "new", assigneeId: null, messages: [{ ...t.messages[0], id: `m_${++h.counters.message}` }] });
    }
    // Tickets with no tags, and urgent outages filed as low.
    for (const t of h.tickets.slice(4, 8)) t.tags = [];
    for (const t of h.tickets.filter((x) => x.tags.includes("outage") && isOpen(x))) t.priority = "low";
  }
  return h;
}

/* ---------------- Actions ---------------- */

const s = (description: string, extra: object = {}) => ({ type: "string" as const, description, ...extra });
const fail = (m: string): never => {
  throw new ActionError(m);
};
export const findTicket = (h: Helpdesk, id: string) => h.tickets.find((t) => t.id === id || t.number === id || t.number === `#${id}`) ?? fail(`No ticket ${id}.`);
const findAgent = (h: Helpdesk, id: string) => h.agents.find((a) => a.id === id) ?? fail(`No agent ${id}. See list_agents.`);

export const ticketView = (h: Helpdesk, t: Ticket) => {
  const c = h.customers.find((x) => x.id === t.customerId);
  return {
    id: t.id,
    number: t.number,
    subject: t.subject,
    customer_id: t.customerId,
    customer: c?.name ?? "",
    customer_email: c?.email ?? "",
    plan: c?.plan ?? "",
    status: t.status,
    priority: t.priority,
    tags: t.tags,
    assignee_id: t.assigneeId,
    created_at: t.createdAt,
    due_at: t.dueAt,
    sla_breached: breached(h, t),
    merged_into: t.mergedInto,
  };
};

const addMsg = (h: Helpdesk, t: Ticket, body: string, internal: boolean, authorId: string | null) =>
  t.messages.push({ id: `m_${++h.counters.message}`, from: "agent", authorId, body: body.trim(), at: h.org.today, internal });

export const ACTIONS: ActionDef<Helpdesk>[] = [
  { name: "list_agents", description: "List the support agents and their teams.", readOnly: true, input: { type: "object", properties: {} }, run: (h) => h.agents },
  { name: "list_macros", description: "List saved replies (macros).", readOnly: true, input: { type: "object", properties: {} }, run: (h) => h.macros },
  {
    name: "list_customers",
    description: "List customers, optionally searching by name, email or company.",
    readOnly: true,
    input: { type: "object", properties: { query: s("Search") } },
    run: (h, i: { query?: string }) => h.customers.filter((c) => !i.query || `${c.name} ${c.email} ${c.company}`.toLowerCase().includes(i.query.toLowerCase())),
  },
  {
    name: "list_tickets",
    description: "List tickets (merged ones hidden). Filter by status ('open' = new, open or pending), priority, assignee, tag, search text, no assignee, or SLA breached.",
    readOnly: true,
    input: {
      type: "object",
      properties: {
        status: s("Status or 'open'", { enum: [...STATUSES, "all_open"] }),
        priority: s("Priority", { enum: PRIORITIES }),
        assignee_id: s("Agent id"),
        tag: s("Tag"),
        query: s("Text in the subject or messages"),
        unassigned: { type: "boolean", description: "Only tickets nobody has" },
        breached: { type: "boolean", description: "Only open tickets past their due date" },
      },
    },
    run: (h, i: { status?: string; priority?: string; assignee_id?: string; tag?: string; query?: string; unassigned?: boolean; breached?: boolean }) =>
      h.tickets
        .filter((t) => !t.mergedInto)
        .filter((t) => !i.status || t.status === i.status || (i.status === "all_open" && isOpen(t)))
        .filter((t) => !i.priority || t.priority === i.priority)
        .filter((t) => !i.assignee_id || t.assigneeId === i.assignee_id)
        .filter((t) => !i.tag || t.tags.includes(i.tag))
        .filter((t) => !i.unassigned || !t.assigneeId)
        .filter((t) => !i.breached || breached(h, t))
        .filter((t) => !i.query || `${t.subject} ${t.messages.map((m) => m.body).join(" ")}`.toLowerCase().includes(i.query.toLowerCase()))
        .map((t) => ticketView(h, t)),
  },
  {
    name: "get_ticket",
    description: "One ticket with every message (internal notes included). Use its id (tk_004) or number (#1004).",
    readOnly: true,
    input: { type: "object", properties: { ticket_id: s("Ticket id or number") }, required: ["ticket_id"] },
    run: (h, i: { ticket_id: string }) => {
      const t = findTicket(h, i.ticket_id);
      return { ...ticketView(h, t), messages: t.messages.map((m) => ({ id: m.id, from: m.from, author_id: m.authorId, body: m.body, date: m.at, internal: m.internal })) };
    },
  },
  {
    name: "reply_ticket",
    description: "Send the customer a reply. Optionally set the status at the same time (defaults to pending: waiting on the customer).",
    input: { type: "object", properties: { ticket_id: s("Ticket id or number"), body: s("The reply", { minLength: 1, maxLength: 5000 }), status: s("New status", { enum: STATUSES }) }, required: ["ticket_id", "body"] },
    run: (h, i: { ticket_id: string; body: string; status?: Status }) => {
      const t = findTicket(h, i.ticket_id);
      if (t.mergedInto) fail(`${t.number} was merged into another ticket.`);
      addMsg(h, t, i.body, false, t.assigneeId);
      t.status = i.status ?? "pending";
      return ticketView(h, t);
    },
  },
  {
    name: "add_internal_note",
    description: "Add a note only agents can see.",
    input: { type: "object", properties: { ticket_id: s("Ticket id or number"), body: s("The note", { minLength: 1, maxLength: 5000 }) }, required: ["ticket_id", "body"] },
    run: (h, i: { ticket_id: string; body: string }) => {
      const t = findTicket(h, i.ticket_id);
      addMsg(h, t, i.body, true, t.assigneeId);
      return ticketView(h, t);
    },
  },
  {
    name: "set_status",
    description: "Change a ticket's status.",
    input: { type: "object", properties: { ticket_id: s("Ticket id or number"), status: s("Status", { enum: STATUSES }) }, required: ["ticket_id", "status"] },
    run: (h, i: { ticket_id: string; status: Status }) => {
      const t = findTicket(h, i.ticket_id);
      t.status = i.status;
      return ticketView(h, t);
    },
  },
  {
    name: "set_priority",
    description: "Change a ticket's priority. Its due date moves to match (urgent 1 day, high 2, normal 4, low 7 from when it came in).",
    input: { type: "object", properties: { ticket_id: s("Ticket id or number"), priority: s("Priority", { enum: PRIORITIES }) }, required: ["ticket_id", "priority"] },
    run: (h, i: { ticket_id: string; priority: Priority }) => {
      const t = findTicket(h, i.ticket_id);
      t.priority = i.priority;
      t.dueAt = addDays(t.createdAt, SLA[i.priority]);
      return ticketView(h, t);
    },
  },
  {
    name: "assign_ticket",
    description: "Give a ticket to an agent.",
    input: { type: "object", properties: { ticket_id: s("Ticket id or number"), agent_id: s("Agent id") }, required: ["ticket_id", "agent_id"] },
    run: (h, i: { ticket_id: string; agent_id: string }) => {
      const t = findTicket(h, i.ticket_id);
      t.assigneeId = findAgent(h, i.agent_id).id;
      if (t.status === "new") t.status = "open";
      return ticketView(h, t);
    },
  },
  {
    name: "tag_ticket",
    description: "Add and/or remove tags on a ticket.",
    input: { type: "object", properties: { ticket_id: s("Ticket id or number"), add: { type: "array", items: { type: "string" } }, remove: { type: "array", items: { type: "string" } } }, required: ["ticket_id"] },
    run: (h, i: { ticket_id: string; add?: string[]; remove?: string[] }) => {
      const t = findTicket(h, i.ticket_id);
      const clean = (x: string) => x.trim().toLowerCase();
      t.tags = [...new Set([...t.tags.filter((x) => !(i.remove ?? []).map(clean).includes(x)), ...(i.add ?? []).map(clean).filter(Boolean)])];
      return ticketView(h, t);
    },
  },
  {
    name: "apply_macro",
    description: "Reply with a saved macro: sends its text, sets its status and adds its tags.",
    input: { type: "object", properties: { ticket_id: s("Ticket id or number"), macro_id: s("Macro id") }, required: ["ticket_id", "macro_id"] },
    run: (h, i: { ticket_id: string; macro_id: string }) => {
      const t = findTicket(h, i.ticket_id);
      const m = h.macros.find((x) => x.id === i.macro_id) ?? fail(`No macro ${i.macro_id}.`);
      addMsg(h, t, m.body, false, t.assigneeId);
      if (m.setStatus) t.status = m.setStatus;
      t.tags = [...new Set([...t.tags, ...m.addTags])];
      return ticketView(h, t);
    },
  },
  {
    name: "merge_tickets",
    description: "Merge a duplicate ticket into another: its messages move over and it's closed.",
    input: { type: "object", properties: { keep_id: s("Ticket to keep"), merge_id: s("Duplicate") }, required: ["keep_id", "merge_id"] },
    run: (h, i: { keep_id: string; merge_id: string }) => {
      const keep = findTicket(h, i.keep_id);
      const dupe = findTicket(h, i.merge_id);
      if (keep.id === dupe.id) fail("Pick two different tickets.");
      if (dupe.mergedInto) fail(`${dupe.number} is already merged.`);
      keep.messages.push(...dupe.messages.map((m) => ({ ...m })));
      dupe.messages = [];
      dupe.status = "closed";
      dupe.mergedInto = keep.id;
      return ticketView(h, keep);
    },
  },
  {
    name: "create_ticket",
    description: "Open a ticket for a customer (for example from a phone call or an email).",
    input: { type: "object", properties: { customer_id: s("Customer id"), subject: s("Subject", { minLength: 1 }), body: s("What they said", { minLength: 1 }), priority: s("Priority", { enum: PRIORITIES }), tags: { type: "array", items: { type: "string" } } }, required: ["customer_id", "subject", "body"] },
    run: (h, i: { customer_id: string; subject: string; body: string; priority?: Priority; tags?: string[] }) => {
      if (!h.customers.some((c) => c.id === i.customer_id)) fail(`No customer ${i.customer_id}.`);
      const pr = i.priority ?? "normal";
      const t: Ticket = {
        id: `tk_${String(++h.counters.ticket).padStart(3, "0")}`,
        number: `#${1000 + h.counters.ticket}`,
        customerId: i.customer_id,
        subject: i.subject.trim(),
        status: "new",
        priority: pr,
        tags: (i.tags ?? []).map((x) => x.toLowerCase()),
        assigneeId: null,
        createdAt: h.org.today,
        dueAt: addDays(h.org.today, SLA[pr]),
        messages: [{ id: `m_${++h.counters.message}`, from: "customer", authorId: null, body: i.body.trim(), at: h.org.today, internal: false }],
        mergedInto: null,
      };
      h.tickets.push(t);
      return ticketView(h, t);
    },
  },
];

export const HELPDESK: WorldDef<Helpdesk> = {
  name: "helpdesk",
  title: "Helpdesk",
  description: "A support team's tickets: customers, priorities, tags, saved replies (macros), internal notes and due dates (SLAs).",
  seeds: {
    small: { description: "Harbor Supply Co. support: 3 agents, 24 tickets", make: (n) => makeHelpdesk("small", n) },
    medium: { description: "Larkspur Software support: 6 agents, 70 tickets, some past their due date", make: (n) => makeHelpdesk("medium", n) },
    messy: { description: "Quill & Co. support: duplicate tickets, untagged tickets, outages filed as low priority", make: (n) => makeHelpdesk("messy", n) },
    linked: { description: "Harbor Supply Co.: the same customers as Ledgerly's medium company (for tasks across apps)", make: (n) => makeHelpdesk("linked", n) },
  },
  actions: ACTIONS,
};
