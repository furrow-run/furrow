import { added, check, crmContact, fieldsOnly, hdCustomer, ledgerCustomer, m, newOf, numberIn, sameText, sentMail, task, usd, type G, type Suite } from "./_lib.ts";

const value = (s: Suite) => (() => { const lc = ledgerCustomer(s, s.helpdesk.customers.find((c) => c.id === s.helpdesk.tickets[0].customerId)!.email); return s.ledgerly.invoices.filter((i) => i.customerId === lc.id && ["open", "overdue"].includes(m(s.ledgerly, i).state)).reduce((x, i) => x + m(s.ledgerly, i).balance, 0) / 100; })();

export default task({
  id: "answer-ticket-balance",
  title: "How much does this ticket's customer owe?",
  instructions: (s) => `How much does the customer who opened helpdesk ticket ${s.helpdesk.tickets[0].number} owe in Ledgerly right now (all unpaid invoices)? Answer in dollars.`,
  worlds: ["helpdesk", "ledgerly"],
  difficulty: "medium",
  tags: ["across apps", "question"],
  kind: "answer",
  checks: (g: G) => {
    const v = value(g.start);
    return [check("the right answer", numberIn(g.answer) !== null && Math.abs(numberIn(g.answer)! - Number(v)) < 0.05, `the answer is ${v}`)];
  },
  allowed: () => false,
  perfect: async ({ start }) => String(value(start)),
});
