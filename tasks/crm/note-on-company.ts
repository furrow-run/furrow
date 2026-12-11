import { added, changedOnly, check, company, contact, dollars, isNew, open, owner, task, usd, type Crm } from "./_lib.ts";

const target = (c: Crm) => c.companies[4];

export default task({
  id: "note-on-company",
  title: "Add a note on a company",
  instructions: (c) => `Add a note on the company ${target(c).name}: "Renewal talks start in Q4."`,
  seed: "small",
  difficulty: "easy",
  tags: ["notes"],
  kind: "change",
  checks: (g) => [check("note on the company", added(g, "notes").some((n) => n.on === "company" && n.targetId === target(g.start).id && /q4/i.test(n.text)), "no matching note")],
  allowed: (c, g) => isNew(c, "notes") && c.after.targetId === target(g.start).id,
  perfect: async ({ start, act }) => {
    await act("add_note", { on: "company", target_id: target(start).id, text: "Renewal talks start in Q4." });
  },
});
