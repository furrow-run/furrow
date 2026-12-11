import { added, check, crmContact, fieldsOnly, hdCustomer, ledgerCustomer, m, newOf, numberIn, sameText, sentMail, task, usd, type G, type Suite } from "./_lib.ts";

// The customer who writes in: the fifth one, in both apps.
const who = (s: Suite) => s.ledgerly.customers[4];
const ticket = (s: Suite) => s.helpdesk.tickets.find((t) => t.subject === "New billing address")!;
const ADDRESS = "500 Pier St, Portland, OR";

export default task({
  id: "new-address",
  title: "A customer moved: update billing, answer the ticket",
  instructions: (s) => `Ticket ${ticket(s).number} from ${who(s).name}: they moved. Put their new address in Ledgerly (their customer record), then reply on the ticket "Updated, thanks!" and mark it solved.`,
  worlds: ["ledgerly", "helpdesk"],
  setup: [{ world: "helpdesk", action: "create_ticket", input: { customer_id: "cu_005", subject: "New billing address", body: `Please use our new address from now on: ${ADDRESS}` } }] as never,
  difficulty: "medium",
  tags: ["across apps", "customers", "replies"],
  kind: "change",
  checks: (g) => [
    check("Ledgerly has the new address", g.end.ledgerly.customers.find((c) => c.id === who(g.start).id)?.address === ADDRESS, "address not updated"),
    check("the ticket got the reply and is solved", (() => { const t = g.end.helpdesk.tickets.find((x) => x.id === ticket(g.start).id)!; return t.status === "solved" && t.messages.some((x) => x.from === "agent" && !x.internal && /updated/i.test(x.body)); })(), "no reply, or not solved"),
  ],
  allowed: (c, g) => fieldsOnly(c, "ledgerly", "customers", who(g.start).id, ["address"]) || fieldsOnly(c, "helpdesk", "tickets", ticket(g.start).id, ["messages", "status"]),
  perfect: async ({ start, act }) => {
    await act("ledgerly_update_customer", { customer_id: who(start).id, address: ADDRESS });
    await act("helpdesk_reply_ticket", { ticket_id: ticket(start).id, body: "Updated, thanks!", status: "solved" });
  },
});
