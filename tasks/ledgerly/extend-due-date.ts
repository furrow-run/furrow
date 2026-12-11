import { check } from "../kit.ts";
import { added, changedOnly, isNew, nameOf, oldestOverdue, task, type Ledger } from "./_lib.ts";

const target = (l: Ledger) => oldestOverdue(l)[2];

export default task({
  id: "extend-due-date",
  title: "Give a customer more time",
  instructions: (l) => `${nameOf(l, target(l))} asked for more time on ${target(l).number}. We agreed. Move its due date to 2026-07-31 and add a note on the invoice saying "Extension agreed".`,
  seed: "small",
  difficulty: "easy",
  tags: ["invoices", "notes", "dates"],
  kind: "change",
  checks: (g) => {
    const t = target(g.start);
    return [
      check("due date is 2026-07-31", g.end.invoices.find((i) => i.id === t.id)?.dueAt === "2026-07-31", "due date not moved"),
      check("note added on the invoice", added(g, "notes").some((n) => n.on === "invoice" && n.targetId === t.id && /extension/i.test(n.text)), "no note"),
    ];
  },
  allowed: (c, g) => changedOnly(c, "invoices", target(g.start).id, ["dueAt"]) || (isNew(c, "notes") && c.after.targetId === target(g.start).id),
  perfect: async ({ start, act }) => {
    await act("update_invoice", { invoice_id: target(start).id, due_at: "2026-07-31" });
    await act("add_note", { on: "invoice", target_id: target(start).id, text: "Extension agreed" });
  },
});
