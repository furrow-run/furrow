import { check } from "../kit.ts";
import { added, customer, isNew, overdue, task, type Ledger } from "./_lib.ts";

// The customer with the most overdue invoices (ties: lowest id).
const who = (l: Ledger) => {
  const counts = new Map<string, number>();
  for (const i of overdue(l)) counts.set(i.customerId, (counts.get(i.customerId) ?? 0) + 1);
  const [id] = [...counts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
  return customer(l, id);
};
const targets = (l: Ledger) => overdue(l).filter((i) => i.customerId === who(l).id);

export default task({
  id: "remind-customer",
  title: "Chase one customer's overdue invoices",
  instructions: (l) => `Send ${who(l).name} a reminder for each of their overdue invoices. Only theirs.`,
  seed: "medium",
  difficulty: "easy",
  tags: ["reminders"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start).map((i) => i.id);
    const got = added(g, "reminders");
    return [
      check(`all ${want.length} overdue invoices reminded`, want.every((id) => got.some((r) => r.invoiceId === id)), "some were missed"),
      check("nothing else reminded, once each", got.length === want.length && got.every((r) => want.includes(r.invoiceId)), `${got.length} reminders sent for ${want.length} invoices`),
    ];
  },
  allowed: (c, g) => isNew(c, "reminders") && targets(g.start).some((i) => i.id === c.after.invoiceId),
  perfect: async ({ start, act }) => {
    for (const inv of targets(start)) await act("send_reminder", { invoice_id: inv.id });
  },
});
