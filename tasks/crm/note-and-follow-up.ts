import { added, changedOnly, check, company, contact, dollars, isNew, open, owner, task, usd, type Crm } from "./_lib.ts";

const target = (c: Crm) => open(c).filter((d) => d.stage === "proposal")[0];

export default task({
  id: "note-and-follow-up",
  title: "Note a call outcome and plan the next step",
  instructions: (c) => `${contact(c, target(c).contactId!).name} called about "${target(c).name}": legal is reviewing the proposal. Add a note on the deal saying "Legal is reviewing", and add a to-do for 2026-07-10 called "Check in with legal".`,
  seed: "medium",
  difficulty: "medium",
  tags: ["notes", "activities", "multi-step"],
  kind: "change",
  checks: (g) => {
    const id = target(g.start).id;
    return [
      check("note on the deal", added(g, "notes").some((n) => n.on === "deal" && n.targetId === id && /legal/i.test(n.text)), "no note"),
      check("to-do for 2026-07-10", added(g, "activities").some((a) => a.dealId === id && a.kind === "task" && !a.done && a.at === "2026-07-10" && /legal/i.test(a.subject)), "no matching to-do"),
    ];
  },
  allowed: (c, g) => (isNew(c, "notes") && c.after.targetId === target(g.start).id) || (isNew(c, "activities") && c.after.dealId === target(g.start).id),
  perfect: async ({ start, act }) => {
    const d = target(start);
    await act("add_note", { on: "deal", target_id: d.id, text: "Legal is reviewing" });
    await act("log_activity", { kind: "task", subject: "Check in with legal", deal_id: d.id, date: "2026-07-10" });
  },
});
