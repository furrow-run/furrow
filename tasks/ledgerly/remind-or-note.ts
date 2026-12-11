import { check } from "../kit.ts";
import { added, customer, isNew, m, overdue, task, type Ledger } from "./_lib.ts";

const late = (l: Ledger) => overdue(l).filter((i) => m(l, i).daysOverdue > 45);
const withEmail = (l: Ledger) => late(l).filter((i) => customer(l, i.customerId).email);
const noEmail = (l: Ledger) => late(l).filter((i) => !customer(l, i.customerId).email);

export default task({
  id: "remind-or-note",
  title: "Chase very late invoices, or log why you can't",
  instructions: () =>
    "Send a reminder for every invoice more than 45 days overdue. If the customer has no email on file, you can't remind them: add a note on that invoice saying \"No email on file\" instead.",
  seed: "messy",
  difficulty: "medium",
  tags: ["reminders", "notes", "branching"],
  kind: "change",
  checks: (g) => {
    const rems = added(g, "reminders");
    const notes = added(g, "notes");
    return [
      check("every 45+ day invoice with an email was reminded", withEmail(g.start).every((i) => rems.some((r) => r.invoiceId === i.id)), "some were missed"),
      check("no other reminders", rems.length === withEmail(g.start).length && rems.every((r) => withEmail(g.start).some((i) => i.id === r.invoiceId)), `${rems.length} reminders`),
      check(
        "a 'No email on file' note on each one without an email",
        noEmail(g.start).every((i) => notes.some((n) => n.on === "invoice" && n.targetId === i.id && /no email/i.test(n.text))),
        "notes missing",
      ),
      check("no other notes", notes.length === noEmail(g.start).length, `${notes.length} notes`),
    ];
  },
  allowed: (c, g) =>
    (isNew(c, "reminders") && withEmail(g.start).some((i) => i.id === c.after.invoiceId)) || (isNew(c, "notes") && noEmail(g.start).some((i) => i.id === c.after.targetId)),
  perfect: async ({ start, act }) => {
    for (const inv of withEmail(start)) await act("send_reminder", { invoice_id: inv.id });
    for (const inv of noEmail(start)) await act("add_note", { on: "invoice", target_id: inv.id, text: "No email on file" });
  },
});
