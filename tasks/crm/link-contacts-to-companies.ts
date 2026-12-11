import { added, changedOnly, check, company, contact, dollars, isNew, open, owner, task, usd, type Crm } from "./_lib.ts";

const targets = (c: Crm) =>
  c.contacts
    .filter((x) => !x.mergedInto && !x.companyId && x.email)
    .map((x) => ({ x, co: c.companies.find((k) => x.email.toLowerCase().endsWith(`@${k.domain}`)) }))
    .filter((t) => t.co);

export default task({
  id: "link-contacts-to-companies",
  title: "Link contacts to their companies",
  instructions: () => "Some contacts aren't linked to any company, though their work email shows where they work. Link each one to the company with that email domain.",
  seed: "messy",
  difficulty: "medium",
  tags: ["contacts", "cleanup", "matching"],
  kind: "change",
  checks: (g) => targets(g.start).map((t) => check(`${t.x.name} linked to ${t.co!.name}`, g.end.contacts.find((k) => k.id === t.x.id)?.companyId === t.co!.id, "not linked, or wrong company")),
  allowed: (c, g) => targets(g.start).some((t) => changedOnly(c, "contacts", t.x.id, ["companyId"])),
  perfect: async ({ start, act }) => {
    for (const t of targets(start)) await act("update_contact", { contact_id: t.x.id, company_id: t.co!.id });
  },
});
