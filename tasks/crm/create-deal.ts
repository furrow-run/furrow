import { added, changedOnly, check, company, contact, dollars, isNew, open, owner, task, usd, type Crm } from "./_lib.ts";

const co = (c: Crm) => c.companies[1];
const ct = (c: Crm) => c.contacts.find((x) => x.companyId === co(c).id)!;
const rep = (c: Crm) => c.owners[1];

export default task({
  id: "create-deal",
  title: "Open a new deal",
  instructions: (c) => `${ct(c).name} at ${co(c).name} wants a quote for "Team seats". Make a deal called "${co(c).name}: Team seats" for $8,500, at the Qualified stage, owned by ${rep(c).name}, expected to close 2026-08-31, with ${ct(c).name} as the contact.`,
  seed: "small",
  difficulty: "easy",
  tags: ["deals", "create"],
  kind: "change",
  checks: (g) => {
    const d = added(g, "deals").find((x) => x.companyId === co(g.start).id);
    return [
      check("one new deal for the company", added(g, "deals").length === 1 && Boolean(d), `${added(g, "deals").length} new deals`),
      check("name, amount, stage and close date", Boolean(d && /team seats/i.test(d.name) && d.amount === 850_000 && d.stage === "qualified" && d.closeDate === "2026-08-31"), "something is off"),
      check("owner and contact", Boolean(d && d.ownerId === rep(g.start).id && d.contactId === ct(g.start).id), "wrong owner or contact"),
    ];
  },
  allowed: (c) => isNew(c, "deals"),
  perfect: async ({ start, act }) => {
    await act("create_deal", { name: `${co(start).name}: Team seats`, company_id: co(start).id, contact_id: ct(start).id, owner_id: rep(start).id, stage: "qualified", amount: 8500, close_date: "2026-08-31" });
  },
});
