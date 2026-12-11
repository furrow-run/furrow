import { check } from "../kit.ts";
import { added, isNew, m, overdue, task, type Ledger } from "./_lib.ts";

const targets = (l: Ledger) => overdue(l).filter((i) => m(l, i).daysOverdue >= 30);

export default task({
  id: "remind-30-overdue",
  title: "Remind every invoice 30+ days overdue",
  instructions: () => "Send a payment reminder for every invoice that is 30 or more days overdue. Don't remind anyone else.",
  seed: "medium",
  difficulty: "easy",
  tags: ["reminders", "filtering"],
  kind: "change",
  checks: (g) => {
    const want = new Set(targets(g.start).map((i) => i.id));
    const got = added(g, "reminders");
    const missing = [...want].filter((id) => !got.some((r) => r.invoiceId === id));
    const extra = got.filter((r) => !want.has(r.invoiceId));
    const twice = [...want].filter((id) => got.filter((r) => r.invoiceId === id).length > 1);
    return [
      check("every 30+ day overdue invoice was reminded", missing.length === 0, `${missing.length} of ${want.size} not reminded`),
      check("no other invoice was reminded", extra.length === 0, `${extra.length} reminder(s) on invoices under 30 days or not overdue`),
      check("no invoice was reminded twice", twice.length === 0, `${twice.length} invoice(s) got more than one reminder`),
    ];
  },
  allowed: (c, g) => isNew(c, "reminders") && targets(g.start).some((i) => i.id === c.after.invoiceId),
  perfect: async ({ start, act }) => {
    for (const inv of targets(start)) await act("send_reminder", { invoice_id: inv.id });
  },
});
