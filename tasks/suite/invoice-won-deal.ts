import { added, check, crmContact, fieldsOnly, hdCustomer, ledgerCustomer, m, newOf, numberIn, sameText, sentMail, task, usd, type G, type Suite } from "./_lib.ts";

const deal = (s: Suite) => s.crm.deals.find((d) => d.stage === "won")!;
const customerOf = (s: Suite) => ledgerCustomer(s, s.crm.contacts.find((c) => c.id === deal(s).contactId)!.email);

export default task({
  id: "invoice-won-deal",
  title: "Invoice a deal that was just won",
  instructions: (s) => `The CRM deal "${deal(s).name}" was won today. Make and send the invoice in Ledgerly for that customer: one line with the deal's name as the item, quantity 1, the deal's amount as the price, normal tax and terms.`,
  worlds: ["crm", "ledgerly"],
  setup: [{ world: "crm", action: "move_deal", input: { deal_id: "dl_001", stage: "won", reason: "Signed" } }] as never,
  difficulty: "medium",
  tags: ["across apps", "invoices"],
  kind: "change",
  checks: (g) => {
    const d = deal(g.start);
    const inv = newOf(g.start.ledgerly.invoices, g.end.ledgerly.invoices)[0];
    return [
      check("an invoice for the right customer", Boolean(inv && inv.customerId === customerOf(g.start).id), "no invoice, or wrong customer"),
      check("one line: the deal, at its amount", Boolean(inv && inv.lines.length === 1 && inv.lines[0].description === d.name && inv.lines[0].quantity === 1 && inv.lines[0].unitPrice === d.amount), "the line is off"),
      check("sent with normal tax", Boolean(inv && inv.status === "sent" && inv.taxRate === 8.25), "not sent or wrong tax"),
    ];
  },
  allowed: (c) => added(c, "ledgerly", "invoices"),
  perfect: async ({ start, act }) => {
    const d = deal(start);
    await act("ledgerly_create_invoice", { customer_id: customerOf(start).id, lines: [{ description: d.name, quantity: 1, unit_price: d.amount / 100 }] });
  },
});
