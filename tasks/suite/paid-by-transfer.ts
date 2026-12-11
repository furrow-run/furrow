import { added, check, crmContact, fieldsOnly, hdCustomer, ledgerCustomer, m, newOf, numberIn, sameText, sentMail, task, usd, type G, type Suite } from "./_lib.ts";

const ticket = (s: Suite) => s.helpdesk.tickets.find((t) => t.subject === "We paid")!;

export default task({
  id: "paid-by-transfer",
  title: "A customer says they paid",
  instructions: (s) => `Ticket ${ticket(s).number}: the customer says they paid. Check what they wrote, record the payment in Ledgerly (bank transfer, their reference, the date they give), then reply on the ticket that it's recorded and mark it solved.`,
  worlds: ["ledgerly", "helpdesk"],
  setup: [{ world: "helpdesk", action: "create_ticket", input: { customer_id: "cu_001", subject: "We paid", body: "We paid INV-1058 in full by bank transfer on 2026-06-27, reference TRX-5521." } }] as never,
  difficulty: "hard",
  tags: ["across apps", "payments", "replies"],
  kind: "change",
  checks: (g) => {
    const i = invoice(g.start);
    const p = newOf(g.start.ledgerly.payments, g.end.ledgerly.payments).find((x) => x.invoiceId === i.id);
    const t = g.end.helpdesk.tickets.find((x) => x.id === ticket(g.start).id)!;
    return [
      check(`${i.number} paid in full`, Boolean(p && p.amount === m(g.start.ledgerly, i).balance), "no full payment"),
      check("bank, TRX-5521, 2026-06-27", Boolean(p && p.method === "bank" && p.reference.includes("TRX-5521") && p.paidAt === "2026-06-27"), "details are off"),
      check("ticket answered and solved", t.status === "solved" && t.messages.some((x) => x.from === "agent" && !x.internal), "not answered or not solved"),
    ];
  },
  allowed: (c, g) => (added(c, "ledgerly", "payments") && c.after.invoiceId === invoice(g.start).id) || fieldsOnly(c, "helpdesk", "tickets", ticket(g.start).id, ["messages", "status"]),
  perfect: async ({ start, act }) => {
    const i = invoice(start);
    await act("ledgerly_record_payment", { invoice_id: i.id, amount: m(start.ledgerly, i).balance / 100, method: "bank", reference: "TRX-5521", paid_at: "2026-06-27" });
    await act("helpdesk_reply_ticket", { ticket_id: ticket(start).id, body: `Thanks, we've recorded your payment for ${i.number}.`, status: "solved" });
  },
});

// The invoice the ticket names (an unpaid, overdue invoice of that customer in the linked company).
const invoice = (s: Suite) => s.ledgerly.invoices.find((i) => i.number === /INV-\d+/.exec(ticket(s).messages[0].body)?.[0])!;
