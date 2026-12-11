// Seed makers: three fake companies with a half year of invoicing. Same seed + number = same data.
//   small  Birch Lane Studio   (design studio, 8 customers, tidy)
//   medium Harbor Supply Co.   (wholesale, 24 customers, busy)
//   messy  Kestrel Print & Sign (print shop, 16 customers, duplicates, missing emails, wrong taxes)
import { rng } from "@furrow/world";
import { addDays, cents, daysBetween, type Customer, type Invoice, type Ledger, type Line, type Payment, type Reminder } from "./model";

const TODAY = "2026-06-30";
const START = "2026-01-05";

type Profile = {
  company: Ledger["company"];
  customers: number;
  invoices: number;
  catalog: [string, number, number][]; // description, min price, max price (dollars)
  payRate: number; // share of past-due invoices that got paid
  messy: boolean;
};

const PROFILES: Record<string, Profile> = {
  small: {
    company: { name: "Birch Lane Studio", email: "billing@birchlane.example", today: TODAY, defaultTaxRate: 8.25, paymentTermsDays: 30 },
    customers: 8,
    invoices: 26,
    catalog: [
      ["Logo design", 600, 1800],
      ["Brand guidelines", 900, 2400],
      ["Website design (per page)", 250, 600],
      ["Photo editing (hour)", 60, 95],
      ["Social media kit", 300, 750],
      ["Print layout", 200, 520],
    ],
    payRate: 0.8,
    messy: false,
  },
  medium: {
    company: { name: "Harbor Supply Co.", email: "ar@harborsupply.example", today: TODAY, defaultTaxRate: 8.25, paymentTermsDays: 30 },
    customers: 24,
    invoices: 115,
    catalog: [
      ["Pallet of copy paper", 180, 260],
      ["Shipping boxes (bundle of 50)", 45, 90],
      ["Packing tape (case)", 38, 64],
      ["Cleaning supplies kit", 70, 140],
      ["Safety gloves (box)", 22, 40],
      ["Shelving unit", 240, 610],
      ["Delivery fee", 35, 85],
    ],
    payRate: 0.72,
    messy: false,
  },
  messy: {
    company: { name: "Kestrel Print & Sign", email: "accounts@kestrelprint.example", today: TODAY, defaultTaxRate: 8.25, paymentTermsDays: 15 },
    customers: 16,
    invoices: 72,
    catalog: [
      ["Business cards (500)", 45, 120],
      ["Vinyl banner", 90, 480],
      ["Yard signs (10)", 110, 260],
      ["Flyers (1,000)", 120, 300],
      ["Window graphics", 300, 1200],
      ["Vehicle wrap (partial)", 900, 2600],
      ["Design time (hour)", 55, 85],
    ],
    payRate: 0.6,
    messy: true,
  },
};

const FIRST = ["Ava", "Ben", "Carla", "Dev", "Elena", "Femi", "Grace", "Hiro", "Iris", "Jonah", "Kira", "Luis", "Maya", "Nate", "Omar", "Priya", "Quinn", "Rosa", "Sam", "Tara", "Umar", "Vera", "Wes", "Yara", "Zane"];
const LAST = ["Alvarez", "Brooks", "Chen", "Dubois", "Evans", "Fischer", "Garcia", "Hughes", "Ito", "Jensen", "Khan", "Lopez", "Moreau", "Novak", "Okafor", "Patel", "Quist", "Reyes", "Silva", "Tanaka", "Ueda", "Varga", "Walsh", "Young"];
const BIZ_A = ["Northwind", "Bluebird", "Copperline", "Driftwood", "Evergreen", "Foxglove", "Granite", "Hollow Oak", "Ironbark", "Juniper", "Keystone", "Lakeside", "Meadow", "Nimbus", "Orchard", "Pinecrest", "Quarry", "Riverstone", "Saltmarsh", "Timberline", "Upland", "Valley", "Willow", "Yellowfield"];
const BIZ_B = ["Traders", "Bakery", "Dental", "Fitness", "Realty", "Coffee", "Builders", "Florist", "Law Group", "Auto Repair", "Yoga", "Brewing", "Clinic", "Outfitters", "Books", "Kitchen"];
const STREETS = ["Main St", "Oak Ave", "Harbor Rd", "Elm St", "Cedar Ln", "Market St", "Hill Rd", "Park Ave", "Lake Dr", "Mill St"];
const CITIES = ["Portland, OR", "Tacoma, WA", "Boise, ID", "Eugene, OR", "Spokane, WA", "Salem, OR"];

function seedNumberMix(name: string, n: number): number {
  let h = 2166136261;
  for (const ch of `${name}:${n}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

const slug = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "");

export function makeLedger(seed: string, seedNumber: number): Ledger {
  const p = PROFILES[seed];
  const r = rng(seedNumberMix(seed, seedNumber));
  const ledger: Ledger = {
    company: { ...p.company },
    customers: [],
    invoices: [],
    payments: [],
    reminders: [],
    notes: [],
    counters: { customer: 0, invoice: 0, payment: 0, reminder: 0, note: 0 },
  };

  // Customers: unique business names, a contact person, an email at the business's domain.
  const usedNames = new Set<string>();
  while (ledger.customers.length < p.customers) {
    const name = `${r.pick(BIZ_A)} ${r.pick(BIZ_B)}`;
    if (usedNames.has(name)) continue;
    usedNames.add(name);
    const first = r.pick(FIRST);
    const last = r.pick(LAST);
    const id = `cus_${String(++ledger.counters.customer).padStart(3, "0")}`;
    ledger.customers.push({
      id,
      name,
      email: `${first.toLowerCase()}@${slug(name)}.example`,
      phone: `(${r.int(200, 989)}) 555-${String(r.int(100, 9999)).padStart(4, "0")}`,
      address: `${r.int(10, 9800)} ${r.pick(STREETS)}, ${r.pick(CITIES)}`,
      createdAt: addDays(START, -r.int(30, 400)),
      mergedInto: null,
    });
  }

  // Invoices spread over the half year, oldest first, numbered in order.
  const span = daysBetween(START, addDays(TODAY, -3));
  const dates = Array.from({ length: p.invoices }, () => addDays(START, r.int(0, span))).sort();
  let number = 1000;
  for (const issuedAt of dates) {
    const customer = r.pick(ledger.customers);
    const lines: Line[] = Array.from({ length: r.int(1, 3) }, () => {
      const [description, lo, hi] = r.pick(p.catalog);
      return { description, quantity: r.int(1, description.includes("hour") ? 12 : 4), unitPrice: cents(r.int(lo, hi)) };
    });
    const inv: Invoice = {
      id: `inv_${String(++ledger.counters.invoice).padStart(3, "0")}`,
      number: `INV-${++number}`,
      customerId: customer.id,
      issuedAt,
      dueAt: addDays(issuedAt, p.company.paymentTermsDays),
      lines,
      taxRate: p.company.defaultTaxRate,
      status: "sent",
      voidedAt: null,
      voidReason: null,
      memo: "",
    };
    ledger.invoices.push(inv);
  }

  // Payments: most invoices that are past due got paid, some on time, some late; a few recent ones too.
  for (const inv of ledger.invoices) {
    const due = daysBetween(inv.dueAt, TODAY);
    const pays = due > 0 ? r.chance(p.payRate) : r.chance(0.25);
    if (!pays) continue;
    const total = totalOf(inv);
    const paidAt = addDays(inv.dueAt, r.chance(0.65) ? -r.int(0, 10) : r.int(1, 25));
    if (paidAt > TODAY) continue;
    const partial = r.chance(0.08);
    const pay: Payment = {
      id: `pay_${String(++ledger.counters.payment).padStart(3, "0")}`,
      invoiceId: inv.id,
      amount: partial ? Math.round(total / 2) : total,
      paidAt: paidAt < inv.issuedAt ? inv.issuedAt : paidAt,
      method: r.pick(["bank", "bank", "card", "check"] as const),
      reference: `${r.pick(["ACH", "CHK", "CARD"])}-${r.int(10000, 99999)}`,
    };
    ledger.payments.push(pay);
  }

  // Reminders already sent on some overdue invoices (one at 7 days, maybe another at 21).
  for (const inv of ledger.invoices) {
    const paid = ledger.payments.filter((x) => x.invoiceId === inv.id).reduce((s, x) => s + x.amount, 0);
    const over = daysBetween(inv.dueAt, TODAY);
    if (paid >= totalOf(inv) || over < 7 || !r.chance(0.5)) continue;
    const customer = ledger.customers.find((c) => c.id === inv.customerId)!;
    const steps = over >= 21 && r.chance(0.5) ? [7, 21] : [7];
    for (const s of steps) {
      const rem: Reminder = {
        id: `rem_${String(++ledger.counters.reminder).padStart(3, "0")}`,
        invoiceId: inv.id,
        sentAt: addDays(inv.dueAt, s),
        to: customer.email,
        message: `Friendly reminder: ${inv.number} is past due.`,
      };
      ledger.reminders.push(rem);
    }
  }

  if (p.messy) makeMessy(ledger, r);
  ledger.reminders.sort((a, b) => (a.sentAt < b.sentAt ? -1 : 1));
  return ledger;
}

function totalOf(inv: Invoice): number {
  const sub = inv.lines.reduce((s, l) => s + Math.round(l.quantity * l.unitPrice), 0);
  return sub + Math.round((sub * inv.taxRate) / 100);
}

// Kestrel's books have the usual small-business mess.
function makeMessy(ledger: Ledger, r: ReturnType<typeof rng>) {
  // Two customers entered twice under slightly different names (same domain), with invoices on both.
  for (const original of ledger.customers.slice(0, 2)) {
    const dupe: Customer = {
      ...original,
      id: `cus_${String(++ledger.counters.customer).padStart(3, "0")}`,
      name: original.name.includes("Traders") ? `${original.name} Inc.` : `${original.name} LLC`,
      email: original.email.replace(/^[^@]+/, "accounts"),
      createdAt: addDays(original.createdAt, 60),
    };
    ledger.customers.push(dupe);
    const theirs = ledger.invoices.filter((i) => i.customerId === original.id);
    for (const inv of theirs.slice(0, Math.max(1, Math.floor(theirs.length / 2)))) inv.customerId = dupe.id;
  }
  // A few customers with no email on file.
  for (const c of ledger.customers.slice(4, 6)) c.email = "";
  // Some invoices were made with 0% tax by mistake.
  const open = ledger.invoices.filter((i) => !ledger.payments.some((p) => p.invoiceId === i.id));
  for (const inv of open.slice(0, 3)) inv.taxRate = 0;
  // An invoice sent twice: same customer, same lines, one day apart.
  const src = ledger.invoices[ledger.invoices.length - 5];
  const twin: Invoice = {
    ...structuredClone(src),
    id: `inv_${String(++ledger.counters.invoice).padStart(3, "0")}`,
    number: `INV-${Math.max(...ledger.invoices.map((i) => Number(i.number.slice(4)))) + 1}`,
    issuedAt: addDays(src.issuedAt, 1),
    dueAt: addDays(src.dueAt, 1),
  };
  ledger.invoices.push(twin);
  // A draft that was never sent (the newest unpaid invoice that isn't one of the above).
  const draft = [...ledger.invoices]
    .reverse()
    .find((i) => i.id !== twin.id && i.id !== src.id && i.taxRate > 0 && !ledger.payments.some((p) => p.invoiceId === i.id));
  if (draft) draft.status = "draft";
  void r;
}

export const SEEDS = {
  small: { description: "Birch Lane Studio: a small design studio, 8 customers, tidy books", make: (n: number) => makeLedger("small", n) },
  medium: { description: "Harbor Supply Co.: a wholesale supplier, 24 customers, a busy half year", make: (n: number) => makeLedger("medium", n) },
  messy: {
    description: "Kestrel Print & Sign: a print shop with duplicate customers, missing emails, wrong taxes and a double invoice",
    make: (n: number) => makeLedger("messy", n),
  },
  // For tasks across apps: the same company as the helpdesk, inbox and CRM "linked" seeds (it's the medium one).
  linked: { description: "Harbor Supply Co. (the medium company), shared with the other apps for tasks across apps", make: (n: number) => makeLedger("medium", n) },
};
