import { check } from "../kit.ts";
import { added, isNew, task, topOwer } from "./_lib.ts";

export default task({
  id: "note-top-overdue",
  title: "Flag the customer with the most overdue",
  instructions: () => "Find the customer with the most money overdue (add up their overdue invoices) and add a note on that customer: \"Call about overdue balance\".",
  seed: "medium",
  difficulty: "medium",
  tags: ["notes", "analysis"],
  kind: "change",
  checks: (g) => {
    const top = topOwer(g.start, "overdue");
    const notes = added(g, "notes");
    return [
      check(`note on ${top.name}`, notes.some((n) => n.on === "customer" && n.targetId === top.id && /overdue/i.test(n.text)), "no matching note on the right customer"),
      check("only that one note", notes.length === 1, `${notes.length} notes added`),
    ];
  },
  allowed: (c, g) => isNew(c, "notes") && c.after.targetId === topOwer(g.start, "overdue").id,
  perfect: async ({ start, act }) => {
    await act("add_note", { on: "customer", target_id: topOwer(start, "overdue").id, text: "Call about overdue balance" });
  },
});
