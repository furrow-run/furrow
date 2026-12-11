import { added, changedOnly, check, company, contact, dollars, isNew, open, owner, task, usd, type Crm } from "./_lib.ts";

const from = (c: Crm) => c.owners[0];
const to = (c: Crm) => c.owners.find((o) => o.id !== from(c).id && o.region === from(c).region)!;
const targets = (c: Crm) => open(c).filter((d) => d.ownerId === from(c).id);

export default task({
  id: "reassign-leaving-rep",
  title: "Hand a leaving rep's deals over",
  instructions: (c) => `${from(c).name} is leaving. Give all of their open deals to ${to(c).name}. Closed (won or lost) deals stay as they are.`,
  seed: "medium",
  difficulty: "medium",
  tags: ["deals", "assignment"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const moved = want.filter((t) => g.end.deals.find((d) => d.id === t.id)?.ownerId === to(g.start).id);
    return [check(`all ${want.length} open deals moved`, moved.length === want.length && want.length > 0, `${moved.length} of ${want.length}`)];
  },
  allowed: (c, g) => targets(g.start).some((t) => changedOnly(c, "deals", t.id, ["ownerId"])),
  perfect: async ({ start, act }) => {
    for (const d of targets(start)) await act("assign_deal", { deal_id: d.id, owner_id: to(start).id });
  },
});
