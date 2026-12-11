import { added, check, crmContact, fieldsOnly, hdCustomer, ledgerCustomer, m, newOf, numberIn, sameText, sentMail, task, usd, type G, type Suite } from "./_lib.ts";

// Open tickets from customers who have an invoice 60+ days overdue.
const pairs = (s: Suite) =>
  s.helpdesk.tickets
    .filter((t) => ["new", "open", "pending"].includes(t.status))
    .map((t) => {
      const lc = ledgerCustomer(s, s.helpdesk.customers.find((c) => c.id === t.customerId)!.email);
      const inv = s.ledgerly.invoices.find((i) => i.customerId === lc?.id && m(s.ledgerly, i).state === "overdue" && m(s.ledgerly, i).daysOverdue >= 60);
      return inv ? { t, inv } : null;
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

export default task({
  id: "owing-and-asking",
  title: "Warn support about customers who owe us",
  instructions: () => "For every open helpdesk ticket from a customer who has an invoice 60 or more days overdue in Ledgerly: add an internal note on the ticket naming the invoice, like \"Owes INV-1012 (60+ days overdue)\".",
  worlds: ["ledgerly", "helpdesk"],
  difficulty: "hard",
  tags: ["across apps", "notes", "lookup"],
  kind: "change",
  checks: (g) => {
    const want = pairs(g.start);
    const ok = want.filter(({ t, inv }) => g.end.helpdesk.tickets.find((x) => x.id === t.id)!.messages.some((x) => x.internal && x.body.includes(inv.number)));
    return [check(`all ${want.length} tickets noted`, want.length > 0 && ok.length === want.length, `${ok.length} of ${want.length}`)];
  },
  allowed: (c, g) => pairs(g.start).some(({ t }) => fieldsOnly(c, "helpdesk", "tickets", t.id, ["messages"])),
  perfect: async ({ start, act }) => {
    for (const { t, inv } of pairs(start)) await act("helpdesk_add_internal_note", { ticket_id: t.id, body: `Owes ${inv.number} (60+ days overdue)` });
  },
});
