import { added, changedOnly, check, company, contact, dollars, isNew, open, owner, task, usd, type Crm } from "./_lib.ts";

const who = (c: Crm) => c.contacts[5];
const email = (c: Crm) => `${who(c).name.split(" ")[0].toLowerCase()}@${company(c, who(c).companyId!).domain}`;

export default task({
  id: "update-email",
  title: "Change a contact's email",
  instructions: (c) => `${who(c).name} has a new email address: ${email(c)}. Update it.`,
  seed: "small",
  difficulty: "easy",
  tags: ["contacts"],
  kind: "change",
  checks: (g) => [check("email updated", g.end.contacts.find((x) => x.id === who(g.start).id)?.email === email(g.start), "not updated")],
  allowed: (c, g) => changedOnly(c, "contacts", who(g.start).id, ["email"]),
  perfect: async ({ start, act }) => {
    await act("update_contact", { contact_id: who(start).id, email: email(start) });
  },
});
