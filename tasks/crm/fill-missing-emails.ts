import { added, changedOnly, check, company, contact, dollars, isNew, open, owner, task, usd, type Crm } from "./_lib.ts";

const missing = (c: Crm) => c.contacts.filter((x) => !x.mergedInto && !x.email && x.companyId).map((x) => ({ x, email: `${x.name.split(" ")[0].toLowerCase()}@${company(c, x.companyId!).domain}` }));

export default task({
  id: "fill-missing-emails",
  title: "Fill in missing emails",
  instructions: (c) => `These contacts have no email on file. Add them:\n\n${missing(c).map((m) => `  ${m.x.name}: ${m.email}`).join("\n")}`,
  seed: "messy",
  difficulty: "easy",
  tags: ["contacts", "cleanup"],
  kind: "change",
  checks: (g) => missing(g.start).map((m) => check(`${m.x.name} has an email`, g.end.contacts.find((k) => k.id === m.x.id)?.email === m.email, "missing or wrong")),
  allowed: (c, g) => missing(g.start).some((m) => changedOnly(c, "contacts", m.x.id, ["email"])),
  perfect: async ({ start, act }) => {
    for (const m of missing(start)) await act("update_contact", { contact_id: m.x.id, email: m.email });
  },
});
