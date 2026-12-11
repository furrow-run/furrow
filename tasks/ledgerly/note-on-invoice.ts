import { check } from "../kit.ts";
import { added, isNew, nameOf, oldestOverdue, task, type Ledger } from "./_lib.ts";

const target = (l: Ledger) => oldestOverdue(l)[0];

export default task({
  id: "note-on-invoice",
  title: "Log a payment promise on an invoice",
  instructions: (l) => `${nameOf(l, target(l))} promised to pay ${target(l).number} by July 10. Add a note on that invoice: "Customer promised payment by July 10."`,
  seed: "small",
  difficulty: "easy",
  tags: ["notes"],
  kind: "change",
  checks: (g) => {
    const notes = added(g, "notes");
    return [
      check("note on the right invoice", notes.some((n) => n.on === "invoice" && n.targetId === target(g.start).id && /july 10/i.test(n.text)), "no matching note on that invoice"),
      check("one note", notes.length === 1, `${notes.length} notes`),
    ];
  },
  allowed: (c, g) => isNew(c, "notes") && c.after.targetId === target(g.start).id,
  perfect: async ({ start, act }) => {
    await act("add_note", { on: "invoice", target_id: target(start).number, text: "Customer promised payment by July 10." });
  },
});
