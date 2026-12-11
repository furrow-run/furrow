import { added, changedOnly, check, company, contact, dollars, isNew, open, owner, task, usd, type Crm } from "./_lib.ts";

const targets = (c: Crm) => open(c).filter((d) => d.amount === 0).map((d, i) => ({ d, dollars: 1200 + i * 800 }));

export default task({
  id: "fix-missing-amounts",
  title: "Fill in deal amounts",
  instructions: (c) => `These open deals have no amount yet. Set them:\n\n${targets(c).map((t) => `  ${t.d.name}: $${t.dollars.toLocaleString("en-US")}`).join("\n")}`,
  seed: "messy",
  difficulty: "easy",
  tags: ["deals", "cleanup"],
  kind: "change",
  checks: (g) => targets(g.start).map((t) => check(`${t.d.name} is $${t.dollars}`, g.end.deals.find((d) => d.id === t.d.id)?.amount === t.dollars * 100, "wrong amount")),
  allowed: (c, g) => targets(g.start).some((t) => changedOnly(c, "deals", t.d.id, ["amount"])),
  perfect: async ({ start, act }) => {
    for (const t of targets(start)) await act("update_deal", { deal_id: t.d.id, amount: t.dollars });
  },
});
