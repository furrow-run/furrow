import { activeContacts, changedOnly, check, repFor, task, type Crm } from "./_lib.ts";

const targets = (c: Crm) => activeContacts(c).filter((x) => !x.ownerId);

export default task({
  id: "assign-unowned",
  title: "Give unowned contacts to their region's rep",
  instructions: () => "Some contacts have no owner. Give each one to the rep who covers the contact's region (each region has one rep).",
  seed: "small",
  difficulty: "medium",
  tags: ["contacts", "assignment"],
  kind: "change",
  checks: (g) => {
    const ok = targets(g.start).filter((t) => g.end.contacts.find((x) => x.id === t.id)?.ownerId === repFor(g.start, t.region).id);
    return [check(`all ${targets(g.start).length} unowned contacts went to the right rep`, ok.length === targets(g.start).length, `${ok.length} of ${targets(g.start).length} right`)];
  },
  allowed: (c, g) => targets(g.start).some((t) => changedOnly(c, "contacts", t.id, ["ownerId"])),
  perfect: async ({ start, act }) => {
    for (const t of targets(start)) await act("assign_contact", { contact_id: t.id, owner_id: repFor(start, t.region).id });
  },
});
