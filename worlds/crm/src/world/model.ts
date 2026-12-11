// The CRM's data: one fake company's sales team, kept as one JSON document per copy. Amounts are in cents;
// agents see and send dollars. The world has its own fixed "today" (org.today).

export type Region = "West" | "Central" | "East" | "South";
export const REGIONS: Region[] = ["West", "Central", "East", "South"];
export const STAGES = ["lead", "qualified", "proposal", "negotiation", "won", "lost"] as const;
export type Stage = (typeof STAGES)[number];
export const OPEN_STAGES: Stage[] = ["lead", "qualified", "proposal", "negotiation"];

export type Owner = { id: string; name: string; email: string; region: Region };
export type Company = { id: string; name: string; domain: string; industry: string; region: Region; size: number };
export type Contact = {
  id: string;
  companyId: string | null;
  name: string;
  email: string;
  phone: string;
  title: string;
  ownerId: string | null;
  region: Region;
  createdAt: string;
  mergedInto: string | null;
};
export type Deal = {
  id: string;
  name: string;
  companyId: string;
  contactId: string | null;
  ownerId: string | null;
  stage: Stage;
  amount: number;
  closeDate: string;
  createdAt: string;
  closedAt: string | null;
  closedReason: string | null;
};
export type Activity = {
  id: string;
  dealId: string | null;
  contactId: string | null;
  kind: "call" | "email" | "meeting" | "task";
  subject: string;
  at: string;
  done: boolean;
  ownerId: string | null;
};
export type Note = { id: string; on: "deal" | "contact" | "company"; targetId: string; text: string; at: string };

export type Crm = {
  org: { name: string; today: string };
  owners: Owner[];
  companies: Company[];
  contacts: Contact[];
  deals: Deal[];
  activities: Activity[];
  notes: Note[];
  counters: { company: number; contact: number; deal: number; activity: number; note: number };
};

export const DAY = 86_400_000;
export const cents = (dollars: number) => Math.round(dollars * 100);
export const dollars = (c: number) => Math.round(c) / 100;
export const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);

export const isOpen = (d: Deal) => OPEN_STAGES.includes(d.stage);
export const activeContacts = (c: Crm) => c.contacts.filter((x) => !x.mergedInto);

// The last day anything happened on a deal (an activity on it, or when it was made).
export function lastTouch(c: Crm, d: Deal): string {
  return c.activities.filter((a) => a.dealId === d.id).reduce((m, a) => (a.at > m ? a.at : m), d.createdAt);
}

// Open deals nobody has touched in `days` days or more.
export const staleDeals = (c: Crm, days = 30) => c.deals.filter((d) => isOpen(d) && daysBetween(lastTouch(c, d), c.org.today) >= days);

export function nextId(c: Crm, kind: keyof Crm["counters"]): string {
  const prefix = { company: "co", contact: "ct", deal: "dl", activity: "ac", note: "nt" }[kind];
  return `${prefix}_${String(++c.counters[kind]).padStart(3, "0")}`;
}
