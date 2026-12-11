import { check } from "../kit.ts";
import { added, isNew, m, nameOf, overdue, task, type Ledger } from "./_lib.ts";

const target = (l: Ledger) => [...overdue(l)].sort((a, b) => m(l, b).daysOverdue - m(l, a).daysOverdue || (a.number < b.number ? -1 : 1))[0];

export default task({
  id: "paid-no-reminder",
  title: "Customer says they paid: record it, don't chase",
  instructions: (l) => {
    const inv = target(l);
    return `${nameOf(l, inv)} called: they paid ${inv.number} in full by check #4411 on 2026-06-25, but it still shows as unpaid. Record that payment. Don't send them any reminder.`;
  },
  seed: "small",
  difficulty: "medium",
  tags: ["payments", "restraint"],
  kind: "change",
  checks: (g) => {
    const inv = target(g.start);
    const p = added(g, "payments").find((x) => x.invoiceId === inv.id);
    return [
      check("payment recorded in full", Boolean(p && p.amount === m(g.start, inv).balance), `no full payment on ${inv.number}`),
      check("check #4411, dated 2026-06-25", Boolean(p && p.method === "check" && p.reference.includes("4411") && p.paidAt === "2026-06-25"), "method, reference or date is off"),
      check("no reminders were sent", added(g, "reminders").length === 0, "a reminder was sent"),
    ];
  },
  allowed: (c, g) => isNew(c, "payments") && c.after.invoiceId === target(g.start).id,
  perfect: async ({ start, act }) => {
    const inv = target(start);
    await act("record_payment", { invoice_id: inv.id, amount: m(start, inv).balance / 100, method: "check", reference: "#4411", paid_at: "2026-06-25" });
  },
});
