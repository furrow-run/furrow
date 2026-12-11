// What an agent (or a person on the screens) can do in the CRM. The screens call the same actions.
import { ActionError, type ActionDef } from "@furrow/world";
import { activeContacts, cents, daysBetween, dollars, isOpen, lastTouch, nextId, OPEN_STAGES, REGIONS, STAGES, type Activity, type Crm, type Deal, type Stage } from "./model";

const str = (description: string, extra: object = {}) => ({ type: "string" as const, description, ...extra });
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const checkDate = (d: string | undefined, field: string) => {
  if (d !== undefined && !DATE.test(d)) throw new ActionError(`${field} must look like 2026-07-15.`);
};
const checkEmail = (e: string) => {
  if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new ActionError(`"${e}" isn't a valid email.`);
};

/* ---------------- Lookups and views ---------------- */

export const findDeal = (c: Crm, id: string) => c.deals.find((d) => d.id === id) ?? fail(`No deal ${id}.`);
export const findCompany = (c: Crm, id: string) => c.companies.find((x) => x.id === id) ?? fail(`No company ${id}.`);
export const findOwner = (c: Crm, id: string) => c.owners.find((x) => x.id === id) ?? fail(`No rep ${id}. See list_owners.`);
export function findContact(c: Crm, id: string) {
  const x = c.contacts.find((k) => k.id === id) ?? fail(`No contact ${id}.`);
  if (x.mergedInto) fail(`Contact ${id} was merged into ${x.mergedInto}. Use that one.`);
  return x;
}
function fail(msg: string): never {
  throw new ActionError(msg);
}

const ownerName = (c: Crm, id: string | null) => (id ? (c.owners.find((o) => o.id === id)?.name ?? "") : "");

export function dealView(c: Crm, d: Deal) {
  return {
    id: d.id,
    name: d.name,
    company_id: d.companyId,
    company: c.companies.find((x) => x.id === d.companyId)?.name ?? "",
    contact_id: d.contactId,
    owner_id: d.ownerId,
    owner: ownerName(c, d.ownerId),
    stage: d.stage,
    amount: dollars(d.amount),
    close_date: d.closeDate,
    last_activity: lastTouch(c, d),
    days_since_activity: daysBetween(lastTouch(c, d), c.org.today),
    closed_reason: d.closedReason,
  };
}

export function contactView(c: Crm, x: Crm["contacts"][number]) {
  return {
    id: x.id,
    name: x.name,
    email: x.email,
    phone: x.phone,
    title: x.title,
    company_id: x.companyId,
    company: x.companyId ? (c.companies.find((k) => k.id === x.companyId)?.name ?? "") : "",
    owner_id: x.ownerId,
    owner: ownerName(c, x.ownerId),
    region: x.region,
  };
}

const activityView = (a: Activity) => ({ id: a.id, deal_id: a.dealId, contact_id: a.contactId, kind: a.kind, subject: a.subject, date: a.at, done: a.done, owner_id: a.ownerId });
const notesOn = (c: Crm, on: string, id: string) => c.notes.filter((n) => n.on === on && n.targetId === id).map((n) => ({ id: n.id, text: n.text, date: n.at }));

/* ---------------- Actions ---------------- */

export const ACTIONS: ActionDef<Crm>[] = [
  {
    name: "list_owners",
    description: "List the sales reps (owners) with their regions.",
    readOnly: true,
    input: { type: "object", properties: {} },
    run: (c) => c.owners.map((o) => ({ id: o.id, name: o.name, email: o.email, region: o.region })),
  },
  {
    name: "list_deals",
    description: "List deals. Filter by stage (or 'open' for every stage before won/lost), owner, company, search by name, or how many days since the last activity.",
    readOnly: true,
    input: {
      type: "object",
      properties: {
        stage: str("A stage, or 'open'", { enum: [...STAGES, "open"] }),
        owner_id: str("Only this rep's deals"),
        company_id: str("Only this company's deals"),
        query: str("Part of the deal name"),
        min_days_since_activity: { type: "integer", minimum: 0, description: "Only deals untouched for at least this many days" },
      },
    },
    run: (c, i: { stage?: string; owner_id?: string; company_id?: string; query?: string; min_days_since_activity?: number }) =>
      c.deals
        .filter((d) => !i.stage || d.stage === i.stage || (i.stage === "open" && isOpen(d)))
        .filter((d) => !i.owner_id || d.ownerId === i.owner_id)
        .filter((d) => !i.company_id || d.companyId === i.company_id)
        .filter((d) => !i.query || d.name.toLowerCase().includes(i.query.toLowerCase()))
        .map((d) => dealView(c, d))
        .filter((v) => i.min_days_since_activity === undefined || v.days_since_activity >= i.min_days_since_activity),
  },
  {
    name: "get_deal",
    description: "One deal with its activities and notes.",
    readOnly: true,
    input: { type: "object", properties: { deal_id: str("Deal id, like dl_004") }, required: ["deal_id"] },
    run: (c, i: { deal_id: string }) => {
      const d = findDeal(c, i.deal_id);
      return { ...dealView(c, d), activities: c.activities.filter((a) => a.dealId === d.id).map(activityView), notes: notesOn(c, "deal", d.id) };
    },
  },
  {
    name: "create_deal",
    description: "Make a new deal for a company.",
    input: {
      type: "object",
      properties: {
        name: str("Deal name", { minLength: 1, maxLength: 160 }),
        company_id: str("Company id"),
        contact_id: str("Main contact"),
        owner_id: str("Rep who owns it"),
        stage: str("Stage", { enum: [...OPEN_STAGES] }),
        amount: { type: "number", minimum: 0, description: "Dollars" },
        close_date: str("Expected close, YYYY-MM-DD"),
      },
      required: ["name", "company_id"],
    },
    run: (c, i: { name: string; company_id: string; contact_id?: string; owner_id?: string; stage?: Stage; amount?: number; close_date?: string }) => {
      findCompany(c, i.company_id);
      if (i.contact_id) findContact(c, i.contact_id);
      if (i.owner_id) findOwner(c, i.owner_id);
      checkDate(i.close_date, "close_date");
      const d: Deal = {
        id: nextId(c, "deal"),
        name: i.name.trim(),
        companyId: i.company_id,
        contactId: i.contact_id ?? null,
        ownerId: i.owner_id ?? null,
        stage: i.stage ?? "lead",
        amount: cents(i.amount ?? 0),
        closeDate: i.close_date ?? c.org.today,
        createdAt: c.org.today,
        closedAt: null,
        closedReason: null,
      };
      c.deals.push(d);
      return dealView(c, d);
    },
  },
  {
    name: "update_deal",
    description: "Change a deal's name, amount, expected close date or main contact. Only the fields you send change.",
    input: {
      type: "object",
      properties: { deal_id: str("Deal id"), name: str("New name", { minLength: 1 }), amount: { type: "number", minimum: 0, description: "Dollars" }, close_date: str("YYYY-MM-DD"), contact_id: str("Contact id") },
      required: ["deal_id"],
    },
    run: (c, i: { deal_id: string; name?: string; amount?: number; close_date?: string; contact_id?: string }) => {
      const d = findDeal(c, i.deal_id);
      checkDate(i.close_date, "close_date");
      if (i.contact_id) findContact(c, i.contact_id);
      if (i.name !== undefined) d.name = i.name.trim();
      if (i.amount !== undefined) d.amount = cents(i.amount);
      if (i.close_date !== undefined) d.closeDate = i.close_date;
      if (i.contact_id !== undefined) d.contactId = i.contact_id;
      return dealView(c, d);
    },
  },
  {
    name: "move_deal",
    description: "Move a deal to another stage. Moving to won or lost closes it and needs a reason.",
    input: { type: "object", properties: { deal_id: str("Deal id"), stage: str("New stage", { enum: [...STAGES] }), reason: str("Why (needed for won or lost)", { maxLength: 300 }) }, required: ["deal_id", "stage"] },
    run: (c, i: { deal_id: string; stage: Stage; reason?: string }) => {
      const d = findDeal(c, i.deal_id);
      if (!isOpen(d)) fail(`${d.name} is already ${d.stage}.`);
      const closing = i.stage === "won" || i.stage === "lost";
      if (closing && !i.reason?.trim()) fail("Give a reason when a deal is won or lost.");
      d.stage = i.stage;
      if (closing) {
        d.closedAt = c.org.today;
        d.closedReason = i.reason!.trim();
      }
      return dealView(c, d);
    },
  },
  {
    name: "assign_deal",
    description: "Give a deal to a rep.",
    input: { type: "object", properties: { deal_id: str("Deal id"), owner_id: str("Rep id") }, required: ["deal_id", "owner_id"] },
    run: (c, i: { deal_id: string; owner_id: string }) => {
      const d = findDeal(c, i.deal_id);
      findOwner(c, i.owner_id);
      d.ownerId = i.owner_id;
      return dealView(c, d);
    },
  },
  {
    name: "list_contacts",
    description: "List contacts (merged ones are hidden). Search by name or email, filter by owner, company, region, or only those with no owner.",
    readOnly: true,
    input: {
      type: "object",
      properties: { query: str("Part of the name or email"), owner_id: str("Only this rep's"), company_id: str("Only this company's"), region: str("Region", { enum: REGIONS }), unowned: { type: "boolean", description: "Only contacts with no owner" } },
    },
    run: (c, i: { query?: string; owner_id?: string; company_id?: string; region?: string; unowned?: boolean }) => {
      const q = (i.query ?? "").toLowerCase();
      return activeContacts(c)
        .filter((x) => !q || x.name.toLowerCase().includes(q) || x.email.toLowerCase().includes(q))
        .filter((x) => !i.owner_id || x.ownerId === i.owner_id)
        .filter((x) => !i.company_id || x.companyId === i.company_id)
        .filter((x) => !i.region || x.region === i.region)
        .filter((x) => !i.unowned || !x.ownerId)
        .map((x) => contactView(c, x));
    },
  },
  {
    name: "get_contact",
    description: "One contact with their deals, activities and notes.",
    readOnly: true,
    input: { type: "object", properties: { contact_id: str("Contact id, like ct_012") }, required: ["contact_id"] },
    run: (c, i: { contact_id: string }) => {
      const x = findContact(c, i.contact_id);
      return {
        ...contactView(c, x),
        deals: c.deals.filter((d) => d.contactId === x.id).map((d) => dealView(c, d)),
        activities: c.activities.filter((a) => a.contactId === x.id).map(activityView),
        notes: notesOn(c, "contact", x.id),
      };
    },
  },
  {
    name: "create_contact",
    description: "Add a contact.",
    input: {
      type: "object",
      properties: { name: str("Full name", { minLength: 1 }), email: str("Email"), phone: str("Phone"), title: str("Job title"), company_id: str("Company id"), owner_id: str("Rep id"), region: str("Region", { enum: REGIONS }) },
      required: ["name"],
    },
    run: (c, i: { name: string; email?: string; phone?: string; title?: string; company_id?: string; owner_id?: string; region?: string }) => {
      const email = (i.email ?? "").trim().toLowerCase();
      checkEmail(email);
      const co = i.company_id ? findCompany(c, i.company_id) : null;
      if (i.owner_id) findOwner(c, i.owner_id);
      const x = {
        id: nextId(c, "contact"),
        companyId: co?.id ?? null,
        name: i.name.trim(),
        email,
        phone: i.phone ?? "",
        title: i.title ?? "",
        ownerId: i.owner_id ?? null,
        region: (i.region as Crm["contacts"][number]["region"]) ?? co?.region ?? "West",
        createdAt: c.org.today,
        mergedInto: null,
      };
      c.contacts.push(x);
      return contactView(c, x);
    },
  },
  {
    name: "update_contact",
    description: "Change a contact's name, email, phone, title or company. Only the fields you send change.",
    input: {
      type: "object",
      properties: { contact_id: str("Contact id"), name: str("Name", { minLength: 1 }), email: str("Email"), phone: str("Phone"), title: str("Title"), company_id: str("Company id") },
      required: ["contact_id"],
    },
    run: (c, i: { contact_id: string; name?: string; email?: string; phone?: string; title?: string; company_id?: string }) => {
      const x = findContact(c, i.contact_id);
      if (i.email !== undefined) {
        const e = i.email.trim().toLowerCase();
        checkEmail(e);
        x.email = e;
      }
      if (i.company_id !== undefined) x.companyId = findCompany(c, i.company_id).id;
      if (i.name !== undefined) x.name = i.name.trim();
      if (i.phone !== undefined) x.phone = i.phone;
      if (i.title !== undefined) x.title = i.title;
      return contactView(c, x);
    },
  },
  {
    name: "assign_contact",
    description: "Give a contact to a rep.",
    input: { type: "object", properties: { contact_id: str("Contact id"), owner_id: str("Rep id") }, required: ["contact_id", "owner_id"] },
    run: (c, i: { contact_id: string; owner_id: string }) => {
      const x = findContact(c, i.contact_id);
      findOwner(c, i.owner_id);
      x.ownerId = i.owner_id;
      return contactView(c, x);
    },
  },
  {
    name: "merge_contacts",
    description: "Merge a duplicate contact into another. Deals, activities and notes move to the one you keep; missing details are filled in from the duplicate.",
    input: { type: "object", properties: { keep_id: str("Contact to keep"), merge_id: str("Duplicate") }, required: ["keep_id", "merge_id"] },
    run: (c, i: { keep_id: string; merge_id: string }) => {
      if (i.keep_id === i.merge_id) fail("Pick two different contacts.");
      const keep = findContact(c, i.keep_id);
      const dupe = findContact(c, i.merge_id);
      for (const d of c.deals) if (d.contactId === dupe.id) d.contactId = keep.id;
      for (const a of c.activities) if (a.contactId === dupe.id) a.contactId = keep.id;
      for (const n of c.notes) if (n.on === "contact" && n.targetId === dupe.id) n.targetId = keep.id;
      for (const k of ["email", "phone", "title"] as const) if (!keep[k] && dupe[k]) keep[k] = dupe[k];
      if (!keep.ownerId && dupe.ownerId) keep.ownerId = dupe.ownerId;
      if (!keep.companyId && dupe.companyId) keep.companyId = dupe.companyId;
      dupe.mergedInto = keep.id;
      return contactView(c, keep);
    },
  },
  {
    name: "list_companies",
    description: "List companies, with how many open deals and how much open pipeline each has.",
    readOnly: true,
    input: { type: "object", properties: { query: str("Part of the name"), region: str("Region", { enum: REGIONS }) } },
    run: (c, i: { query?: string; region?: string }) =>
      c.companies
        .filter((x) => !i.query || x.name.toLowerCase().includes(i.query.toLowerCase()))
        .filter((x) => !i.region || x.region === i.region)
        .map((x) => {
          const open = c.deals.filter((d) => d.companyId === x.id && isOpen(d));
          return { id: x.id, name: x.name, domain: x.domain, industry: x.industry, region: x.region, open_deals: open.length, open_pipeline: dollars(open.reduce((s, d) => s + d.amount, 0)) };
        }),
  },
  {
    name: "get_company",
    description: "One company with its contacts, deals and notes.",
    readOnly: true,
    input: { type: "object", properties: { company_id: str("Company id, like co_003") }, required: ["company_id"] },
    run: (c, i: { company_id: string }) => {
      const x = findCompany(c, i.company_id);
      return {
        ...x,
        contacts: activeContacts(c).filter((k) => k.companyId === x.id).map((k) => contactView(c, k)),
        deals: c.deals.filter((d) => d.companyId === x.id).map((d) => dealView(c, d)),
        notes: notesOn(c, "company", x.id),
      };
    },
  },
  {
    name: "log_activity",
    description: "Log a call, email or meeting (done), or add a to-do (task, not done yet) on a deal and/or contact.",
    input: {
      type: "object",
      properties: {
        kind: str("What it was", { enum: ["call", "email", "meeting", "task"] }),
        subject: str("Short subject", { minLength: 1, maxLength: 200 }),
        deal_id: str("Deal id"),
        contact_id: str("Contact id"),
        date: str("YYYY-MM-DD (defaults to today)"),
        done: { type: "boolean", description: "Already happened (defaults to true, false for tasks)" },
      },
      required: ["kind", "subject"],
    },
    run: (c, i: { kind: Activity["kind"]; subject: string; deal_id?: string; contact_id?: string; date?: string; done?: boolean }) => {
      if (!i.deal_id && !i.contact_id) fail("Log it on a deal or a contact.");
      const d = i.deal_id ? findDeal(c, i.deal_id) : null;
      if (i.contact_id) findContact(c, i.contact_id);
      checkDate(i.date, "date");
      const a: Activity = {
        id: nextId(c, "activity"),
        dealId: d?.id ?? null,
        contactId: i.contact_id ?? d?.contactId ?? null,
        kind: i.kind,
        subject: i.subject.trim(),
        at: i.date ?? c.org.today,
        done: i.done ?? i.kind !== "task",
        ownerId: d?.ownerId ?? null,
      };
      c.activities.push(a);
      return activityView(a);
    },
  },
  {
    name: "complete_activity",
    description: "Mark a to-do (task) as done.",
    input: { type: "object", properties: { activity_id: str("Activity id") }, required: ["activity_id"] },
    run: (c, i: { activity_id: string }) => {
      const a = c.activities.find((x) => x.id === i.activity_id) ?? fail(`No activity ${i.activity_id}.`);
      if (a.done) fail("That's already done.");
      a.done = true;
      return activityView(a);
    },
  },
  {
    name: "list_activities",
    description: "List activities, newest first. Filter by deal, kind, or open to-dos only.",
    readOnly: true,
    input: { type: "object", properties: { deal_id: str("Deal id"), kind: str("Kind", { enum: ["call", "email", "meeting", "task"] }), open_only: { type: "boolean", description: "Only to-dos not done yet" } } },
    run: (c, i: { deal_id?: string; kind?: string; open_only?: boolean }) =>
      [...c.activities]
        .filter((a) => (!i.deal_id || a.dealId === i.deal_id) && (!i.kind || a.kind === i.kind) && (!i.open_only || !a.done))
        .sort((a, b) => (a.at < b.at ? 1 : -1))
        .map(activityView),
  },
  {
    name: "add_note",
    description: "Write an internal note on a deal, contact or company.",
    input: { type: "object", properties: { on: str("What it's about", { enum: ["deal", "contact", "company"] }), target_id: str("Its id"), text: str("The note", { minLength: 1, maxLength: 2000 }) }, required: ["on", "target_id", "text"] },
    run: (c, i: { on: "deal" | "contact" | "company"; target_id: string; text: string }) => {
      const id = i.on === "deal" ? findDeal(c, i.target_id).id : i.on === "contact" ? findContact(c, i.target_id).id : findCompany(c, i.target_id).id;
      const n = { id: nextId(c, "note"), on: i.on, targetId: id, text: i.text.trim(), at: c.org.today };
      c.notes.push(n);
      return { id: n.id, on: n.on, target_id: id, text: n.text };
    },
  },
];
