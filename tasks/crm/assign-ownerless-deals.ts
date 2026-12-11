import { added, changedOnly, check, company, contact, dollars, isNew, open, owner, task, usd, type Crm } from "./_lib.ts";

const targets = (c: Crm) => open(c).filter((d) => !d.ownerId);

export default task({
  id: "assign-ownerless-deals",
  title: "Give ownerless deals to the contact's rep",
  instructions: () => "Some open deals have no owner. Give each one to the rep who owns the deal's main contact.",
  seed: "small",
  setup: [{ action: "create_deal", input: { name: "Walk-in lead", company_id: "co_001", contact_id: "ct_001" } }, { action: "create_deal", input: { name: "Website form lead", company_id: "co_002", contact_id: "ct_002" } }],
  difficulty: "medium",
  tags: ["deals", "assignment"],
  kind: "change",
  checks: (g) => targets(g.start).map((t) => check(`${t.name} goes to the contact's rep`, g.end.deals.find((d) => d.id === t.id)?.ownerId === contact(g.start, t.contactId!).ownerId, "wrong or no owner")),
  allowed: (c, g) => targets(g.start).some((t) => changedOnly(c, "deals", t.id, ["ownerId"])),
  perfect: async ({ start, act }) => {
    for (const d of targets(start)) await act("assign_deal", { deal_id: d.id, owner_id: contact(start, d.contactId!).ownerId! });
  },
});
