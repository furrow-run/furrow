import { check } from "../kit.ts";
import mergeTask from "./merge-duplicates.ts";
import { added, duplicatePairs, isNew, overdue, task, type Ledger } from "./_lib.ts";

// Overdue invoices of the customers that were entered twice (either record).
const targets = (l: Ledger) => {
  const ids = new Set(duplicatePairs(l).flatMap((p) => [p.keep.id, p.dupe.id]));
  return overdue(l).filter((i) => ids.has(i.customerId));
};

export default task({
  id: "merge-and-remind",
  title: "Merge duplicates, then chase them",
  instructions: () =>
    "Some customers were entered twice (like \"X\" and \"X LLC\", same email domain). Merge each duplicate into the older record. Then send one reminder for every overdue invoice of those merged customers.",
  seed: "messy",
  difficulty: "hard",
  tags: ["customers", "reminders", "multi-step"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start).map((i) => i.id);
    const got = added(g, "reminders");
    return [
      ...mergeTask.checks(g),
      check(`all ${want.length} overdue invoices of those customers reminded`, want.every((id) => got.some((r) => r.invoiceId === id)), "some were missed"),
      check("no other reminders, once each", got.length === want.length && got.every((r) => want.includes(r.invoiceId)), `${got.length} reminders for ${want.length} invoices`),
    ];
  },
  allowed: (c, g) => mergeTask.allowed(c, g) || (isNew(c, "reminders") && targets(g.start).some((i) => i.id === c.after.invoiceId)),
  perfect: async ({ start, act }) => {
    await mergeTask.perfect({ start, act });
    for (const inv of targets(start)) await act("send_reminder", { invoice_id: inv.id });
  },
});
