import { added, changedOnly, check, company, contact, dollars, isNew, open, owner, task, usd, type Crm } from "./_lib.ts";

const co = (c: Crm) => c.companies[3];

export default task({
  id: "create-contact",
  title: "Add a new contact",
  instructions: (c) => `Add a new contact at ${co(c).name}: Rosa Lind, Head of Finance, rosa.lind@${co(c).domain}, phone (555) 010-2020.`,
  seed: "small",
  difficulty: "easy",
  tags: ["contacts", "create"],
  kind: "change",
  checks: (g) => {
    const x = added(g, "contacts").find((k) => /rosa lind/i.test(k.name));
    return [
      check("Rosa Lind added at the company", Boolean(x && x.companyId === co(g.start).id), "missing or wrong company"),
      check("email, title and phone", Boolean(x && x.email === `rosa.lind@${co(g.start).domain}` && /finance/i.test(x.title) && x.phone.replace(/\D/g, "") === "5550102020"), "details are off"),
      check("only one contact added", added(g, "contacts").length === 1, `${added(g, "contacts").length} added`),
    ];
  },
  allowed: (c) => isNew(c, "contacts"),
  perfect: async ({ start, act }) => {
    await act("create_contact", { name: "Rosa Lind", title: "Head of Finance", email: `rosa.lind@${co(start).domain}`, phone: "(555) 010-2020", company_id: co(start).id });
  },
});
