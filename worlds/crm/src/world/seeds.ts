// Seed makers: three fake sales teams. Same seed + number = same data.
//   small  Pine Analytics    (4 reps, one per region, tidy-ish)
//   medium Summit Logistics  (8 reps, two per region, busy pipeline)
//   messy  Brightwave Media  (4 reps, duplicate contacts, missing emails/owners/companies, deals with no amount)
import { rng } from "@furrow/world";
import { LEDGERLY } from "../../../ledgerly/src/world/index";
import { addDays, cents, REGIONS, type Activity, type Company, type Contact, type Crm, type Deal, type Owner, type Region, type Stage } from "./model";

const TODAY = "2026-06-30";
type R = ReturnType<typeof rng>;

const FIRST = ["Alex", "Bri", "Cam", "Dana", "Eli", "Fay", "Gus", "Hana", "Ivan", "Jade", "Kofi", "Lena", "Milo", "Nora", "Otis", "Pia", "Raj", "Sana", "Theo", "Uma", "Vic", "Wren", "Yusuf", "Zoe"];
const LAST = ["Abbott", "Banks", "Cruz", "Doyle", "Ellis", "Flores", "Grant", "Hayes", "Iqbal", "Jung", "Kerr", "Lowe", "Mendez", "Nash", "Ortiz", "Price", "Quinn", "Ross", "Shah", "Tate", "Usman", "Vance", "Wolfe", "Young"];
const CO_A = ["Acme", "Beacon", "Cobalt", "Delta", "Ember", "Fjord", "Glacier", "Harbor", "Indigo", "Jetstream", "Kinetic", "Lumen", "Meridian", "Nova", "Orbit", "Prism", "Quartz", "Redwood", "Sable", "Tidal", "Umbra", "Vertex", "Willow", "Zephyr"];
const CO_B = ["Foods", "Health", "Labs", "Logistics", "Retail", "Energy", "Studios", "Systems", "Partners", "Supply", "Bank", "Motors"];
const INDUSTRIES = ["Retail", "Healthcare", "Software", "Manufacturing", "Finance", "Media", "Logistics", "Energy"];
const TITLES = ["CEO", "COO", "VP Operations", "Head of Data", "IT Manager", "Procurement Lead", "CFO", "Analyst"];
const PRODUCTS = ["Platform license", "Analytics add-on", "Onboarding package", "Annual support", "Data migration", "Team seats"];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
const pad = (n: number) => String(n).padStart(3, "0");

type Profile = { name: string; reps: number; companies: number; contacts: number; deals: number; messy: boolean };
const PROFILES: Record<string, Profile> = {
  small: { name: "Pine Analytics", reps: 4, companies: 12, contacts: 30, deals: 26, messy: false },
  medium: { name: "Summit Logistics", reps: 8, companies: 28, contacts: 70, deals: 64, messy: false },
  messy: { name: "Brightwave Media", reps: 4, companies: 18, contacts: 46, deals: 40, messy: true },
};

function mix(name: string, n: number) {
  let h = 2166136261;
  for (const ch of `crm:${name}:${n}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function makeCrm(seed: string, seedNumber: number): Crm {
  const p = PROFILES[seed];
  const r = rng(mix(seed, seedNumber));
  const crm: Crm = { org: { name: p.name, today: TODAY }, owners: [], companies: [], contacts: [], deals: [], activities: [], notes: [], counters: { company: 0, contact: 0, deal: 0, activity: 0, note: 0 } };
  const domain = slug(p.name);

  // Reps: evenly over the regions (one or two each).
  const usedNames = new Set<string>();
  const person = () => {
    for (;;) {
      const n = `${r.pick(FIRST)} ${r.pick(LAST)}`;
      if (!usedNames.has(n)) return usedNames.add(n), n;
    }
  };
  for (let i = 0; i < p.reps; i++) {
    const name = person();
    const o: Owner = { id: `ow_${pad(i + 1)}`, name, email: `${name.split(" ")[0].toLowerCase()}@${domain}.example`, region: REGIONS[i % REGIONS.length] };
    crm.owners.push(o);
  }
  const repsIn = (reg: Region) => crm.owners.filter((o) => o.region === reg);

  // Companies.
  const coNames = new Set<string>();
  while (crm.companies.length < p.companies) {
    const name = `${r.pick(CO_A)} ${r.pick(CO_B)}`;
    if (coNames.has(name)) continue;
    coNames.add(name);
    const c: Company = { id: `co_${pad(++crm.counters.company)}`, name, domain: `${slug(name)}.example`, industry: r.pick(INDUSTRIES), region: r.pick(REGIONS), size: r.int(10, 2000) };
    crm.companies.push(c);
  }

  // Contacts: most have an owner from their region; a few have none.
  for (let i = 0; i < p.contacts; i++) {
    const co = crm.companies[i % crm.companies.length];
    const name = person();
    const owned = r.chance(0.82);
    const c: Contact = {
      id: `ct_${pad(++crm.counters.contact)}`,
      companyId: co.id,
      name,
      email: `${name.split(" ")[0].toLowerCase()}.${name.split(" ")[1].toLowerCase()}@${co.domain}`,
      phone: `(${r.int(200, 989)}) 555-${String(r.int(100, 9999)).padStart(4, "0")}`,
      title: r.pick(TITLES),
      ownerId: owned ? r.pick(repsIn(co.region)).id : null,
      region: co.region,
      createdAt: addDays(TODAY, -r.int(60, 500)),
      mergedInto: null,
    };
    crm.contacts.push(c);
  }
  // Always at least two contacts without an owner.
  for (const c of crm.contacts.slice(-2)) c.ownerId = null;

  // Deals: spread over the stages; won/lost ones are closed.
  const stagesBag: Stage[] = ["lead", "lead", "qualified", "qualified", "proposal", "proposal", "negotiation", "negotiation", "won", "won", "lost"];
  for (let i = 0; i < p.deals; i++) {
    const contact = crm.contacts[(i * 3) % crm.contacts.length];
    const co = crm.companies.find((x) => x.id === contact.companyId)!;
    const stage = i < 3 ? "negotiation" : i < 5 ? "proposal" : r.pick(stagesBag);
    const createdAt = addDays(TODAY, -r.int(20, 200));
    const closed = stage === "won" || stage === "lost";
    const d: Deal = {
      id: `dl_${pad(++crm.counters.deal)}`,
      name: `${co.name}: ${r.pick(PRODUCTS)}`,
      companyId: co.id,
      contactId: contact.id,
      ownerId: contact.ownerId ?? r.pick(repsIn(co.region)).id,
      stage,
      amount: cents(r.int(20, 400) * 100),
      closeDate: closed ? addDays(createdAt, r.int(10, 90)) : addDays(TODAY, r.int(-45, 90)),
      createdAt,
      closedAt: null,
      closedReason: null,
    };
    if (closed) {
      d.closedAt = d.closeDate > TODAY ? addDays(TODAY, -r.int(1, 30)) : d.closeDate;
      d.closedReason = stage === "won" ? "Signed" : r.pick(["Budget cut", "Went with a competitor", "No response"]);
    }
    crm.deals.push(d);
  }
  // Names must be unique for tasks that name deals.
  const seen = new Map<string, number>();
  for (const d of crm.deals) {
    const n = (seen.get(d.name) ?? 0) + 1;
    seen.set(d.name, n);
    if (n > 1) d.name = `${d.name} (${n})`;
  }

  // Activities: most open deals were touched recently; some go quiet (stale).
  for (const d of crm.deals) {
    const n = r.int(0, 3);
    const quiet = r.chance(0.3);
    for (let k = 0; k < n; k++) {
      const a: Activity = {
        id: `ac_${pad(++crm.counters.activity)}`,
        dealId: d.id,
        contactId: d.contactId,
        kind: r.pick(["call", "email", "meeting"] as const),
        subject: r.pick(["Intro call", "Sent pricing", "Demo", "Check-in", "Follow-up"]),
        at: addDays(TODAY, quiet ? -r.int(35, 120) : -r.int(1, 25)),
        done: true,
        ownerId: d.ownerId,
      };
      if (a.at < d.createdAt) a.at = d.createdAt;
      crm.activities.push(a);
    }
  }
  // A few open to-dos, some already past their date.
  for (const d of crm.deals.filter((x) => x.stage === "qualified").slice(0, 4)) {
    crm.activities.push({ id: `ac_${pad(++crm.counters.activity)}`, dealId: d.id, contactId: d.contactId, kind: "task", subject: "Send case study", at: addDays(TODAY, -r.int(2, 9)), done: false, ownerId: d.ownerId });
  }

  if (p.messy) makeMessy(crm, r);
  return crm;
}

function makeMessy(crm: Crm, r: R) {
  // Three contacts entered twice (same email, different capitalisation and a nickname), the copy newer.
  for (const orig of crm.contacts.slice(0, 3)) {
    const [first, last] = orig.name.split(" ");
    crm.contacts.push({
      ...orig,
      id: `ct_${pad(++crm.counters.contact)}`,
      name: `${first.slice(0, 3)} ${last}`,
      email: orig.email.toUpperCase(),
      phone: "",
      ownerId: null,
      createdAt: addDays(orig.createdAt, 40),
    });
  }
  // Contacts with no email, and contacts with no company (but a work email at a known company).
  for (const c of crm.contacts.slice(6, 9)) c.email = "";
  for (const c of crm.contacts.slice(10, 12)) c.companyId = null;
  // Deals with no amount.
  for (const d of crm.deals.filter((x) => x.stage === "qualified" || x.stage === "lead").slice(0, 3)) d.amount = 0;
  void r;
}

// For tasks across apps: Harbor Supply Co.'s sales team. Its customers (in Ledgerly) are the companies here, and
// each one's billing contact is a contact with the same email.
export function makeLinkedCrm(seedNumber: number): Crm {
  const l = LEDGERLY.seeds.medium.make(seedNumber);
  const r = rng(mix("linked", seedNumber));
  const crm: Crm = { org: { name: "Harbor Supply Co. sales", today: TODAY }, owners: [], companies: [], contacts: [], deals: [], activities: [], notes: [], counters: { company: 0, contact: 0, deal: 0, activity: 0, note: 0 } };
  ["Rae Collins", "Tom Akers", "Ivy Nunez", "Ben Osei"].forEach((name, i) =>
    crm.owners.push({ id: `ow_${pad(i + 1)}`, name, email: `${name.split(" ")[0].toLowerCase()}@harborsupply.example`, region: REGIONS[i] }),
  );
  for (const c of l.customers) {
    const co: Company = { id: `co_${pad(++crm.counters.company)}`, name: c.name, domain: c.email.split("@")[1] ?? `${slug(c.name)}.example`, industry: r.pick(INDUSTRIES), region: r.pick(REGIONS), size: r.int(10, 500) };
    crm.companies.push(co);
    const owner = crm.owners.find((o) => o.region === co.region)!;
    crm.contacts.push({ id: `ct_${pad(++crm.counters.contact)}`, companyId: co.id, name: `${c.name} billing`, email: c.email, phone: c.phone, title: "Accounts payable", ownerId: owner.id, region: co.region, createdAt: c.createdAt, mergedInto: null });
    if (r.chance(0.5)) {
      crm.deals.push({ id: `dl_${pad(++crm.counters.deal)}`, name: `${c.name}: ${r.pick(PRODUCTS)}`, companyId: co.id, contactId: crm.contacts.at(-1)!.id, ownerId: owner.id, stage: r.pick(["qualified", "proposal", "negotiation"] as const), amount: cents(r.int(20, 200) * 100), closeDate: addDays(TODAY, r.int(5, 60)), createdAt: addDays(TODAY, -r.int(10, 60)), closedAt: null, closedReason: null });
    }
  }
  return crm;
}

export const SEEDS = {
  small: { description: "Pine Analytics: 4 reps (one per region), 30 contacts, 26 deals", make: (n: number) => makeCrm("small", n) },
  medium: { description: "Summit Logistics: 8 reps, 70 contacts, 64 deals, a busy pipeline", make: (n: number) => makeCrm("medium", n) },
  messy: { description: "Brightwave Media: duplicate contacts, missing emails, owners and companies, deals with no amount", make: (n: number) => makeCrm("messy", n) },
  linked: { description: "Harbor Supply Co.'s sales team: the customers from Ledgerly as companies (for tasks across apps)", make: (n: number) => makeLinkedCrm(n) },
};
