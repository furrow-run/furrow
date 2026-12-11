import { added, check, crmContact, fieldsOnly, hdCustomer, ledgerCustomer, m, newOf, numberIn, sameText, sentMail, task, usd, type G, type Suite } from "./_lib.ts";

// The customer with the most money 30+ days overdue.
const late = (s: Suite) => s.ledgerly.invoices.filter((i) => m(s.ledgerly, i).state === "overdue" && m(s.ledgerly, i).daysOverdue >= 30);
const who = (s: Suite) => {
  const sum = new Map<string, number>();
  for (const i of late(s)) sum.set(i.customerId, (sum.get(i.customerId) ?? 0) + m(s.ledgerly, i).balance);
  return s.ledgerly.customers.find((c) => c.id === [...sum.entries()].sort((a, b) => b[1] - a[1])[0][0])!;
};
const targets = (s: Suite) => late(s).filter((i) => i.customerId === who(s).id);

export default task({
  id: "remind-and-sent",
  title: "Chase a customer's late invoices",
  instructions: (s) => `Send ${who(s).name} a reminder in Ledgerly for each of their invoices 30 or more days overdue. The reminders go out by email, so they'll show up in your Sent folder.`,
  worlds: ["ledgerly", "inbox"],
  difficulty: "medium",
  tags: ["across apps", "reminders"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const rems = newOf(g.start.ledgerly.reminders, g.end.ledgerly.reminders);
    const mail = newOf(g.start.inbox.messages, g.end.inbox.messages).filter((x) => x.folder === "sent" && x.to.includes(who(g.start).email));
    return [
      check(`all ${want.length} reminded in Ledgerly`, want.length > 0 && want.every((i) => rems.some((r) => r.invoiceId === i.id)) && rems.length === want.length, `${rems.length} reminders`),
      check("each one went out by email", mail.length === want.length, `${mail.length} emails in Sent`),
    ];
  },
  allowed: (c, g) => (added(c, "ledgerly", "reminders") && targets(g.start).some((i) => i.id === c.after.invoiceId)) || sentMail(c),
  perfect: async ({ start, act }) => {
    for (const i of targets(start)) await act("ledgerly_send_reminder", { invoice_id: i.id });
  },
});
