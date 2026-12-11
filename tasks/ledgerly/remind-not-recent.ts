import { check } from "../kit.ts";
import { addDays, added, isNew, overdue, task, type Ledger } from "./_lib.ts";

// Overdue invoices with no reminder in the last 14 days.
const targets = (l: Ledger) => {
  const since = addDays(l.company.today, -14);
  return overdue(l).filter((i) => !l.reminders.some((r) => r.invoiceId === i.id && r.sentAt >= since));
};

export default task({
  id: "remind-not-recent",
  title: "Remind overdue invoices not chased in two weeks",
  instructions: () => "Send a reminder for every overdue invoice that hasn't had a reminder in the last 14 days. Skip invoices that were reminded in the last 14 days.",
  seed: "medium",
  difficulty: "medium",
  tags: ["reminders", "filtering", "dates"],
  kind: "change",
  checks: (g) => {
    const want = new Set(targets(g.start).map((i) => i.id));
    const got = added(g, "reminders");
    const missing = [...want].filter((id) => !got.some((r) => r.invoiceId === id));
    const extra = got.filter((r) => !want.has(r.invoiceId));
    return [
      check("every overdue invoice without a recent reminder was reminded", missing.length === 0, `${missing.length} of ${want.size} not reminded`),
      check("recently reminded and non-overdue invoices were left alone", extra.length === 0, `${extra.length} reminder(s) that shouldn't have been sent`),
      check("one reminder each", got.length === new Set(got.map((r) => r.invoiceId)).size, "some invoice got more than one reminder"),
    ];
  },
  allowed: (c, g) => isNew(c, "reminders") && targets(g.start).some((i) => i.id === c.after.invoiceId),
  perfect: async ({ start, act }) => {
    for (const inv of targets(start)) await act("send_reminder", { invoice_id: inv.number });
  },
});
