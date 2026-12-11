import { added, changedOnly, check, company, contact, dollars, isNew, open, owner, task, usd, type Crm } from "./_lib.ts";

const target = (c: Crm) => c.deals.filter((d) => d.stage === "proposal")[0];

export default task({
  id: "mark-lost",
  title: "Mark a deal lost",
  instructions: (c) => `${company(c, target(c).companyId).name} told us they went with a competitor. Mark the deal "${target(c).name}" as Lost, reason "Went with a competitor".`,
  seed: "small",
  difficulty: "easy",
  tags: ["deals", "stages"],
  kind: "change",
  checks: (g) => {
    const d = g.end.deals.find((x) => x.id === target(g.start).id)!;
    return [check("the deal is lost with the reason", d.stage === "lost" && /competitor/i.test(d.closedReason ?? ""), `stage ${d.stage}, reason "${d.closedReason ?? ""}"`)];
  },
  allowed: (c, g) => changedOnly(c, "deals", target(g.start).id, ["stage", "closedAt", "closedReason"]),
  perfect: async ({ start, act }) => {
    await act("move_deal", { deal_id: target(start).id, stage: "lost", reason: "Went with a competitor" });
  },
});
