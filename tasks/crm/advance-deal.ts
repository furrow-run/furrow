import { added, changedOnly, check, company, contact, dollars, isNew, open, owner, task, usd, type Crm } from "./_lib.ts";

const target = (c: Crm) => c.deals.filter((d) => d.stage === "qualified")[1];

export default task({
  id: "advance-deal",
  title: "Move a deal forward",
  instructions: (c) => `We sent the proposal for "${target(c).name}". Move it to the Proposal stage.`,
  seed: "medium",
  difficulty: "easy",
  tags: ["deals", "stages"],
  kind: "change",
  checks: (g) => [check("at the proposal stage", g.end.deals.find((d) => d.id === target(g.start).id)?.stage === "proposal", "not moved")],
  allowed: (c, g) => changedOnly(c, "deals", target(g.start).id, ["stage"]),
  perfect: async ({ start, act }) => {
    await act("move_deal", { deal_id: target(start).id, stage: "proposal" });
  },
});
