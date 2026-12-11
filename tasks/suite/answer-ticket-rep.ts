import { added, check, crmContact, fieldsOnly, hdCustomer, ledgerCustomer, m, newOf, numberIn, sameText, sentMail, task, usd, type G, type Suite } from "./_lib.ts";

const value = (s: Suite) => (() => { const email = s.helpdesk.customers.find((c) => c.id === s.helpdesk.tickets[1].customerId)!.email; return s.crm.owners.find((o) => o.id === crmContact(s, email).ownerId)!.name; })();

export default task({
  id: "answer-ticket-rep",
  title: "Who is this customer's sales rep?",
  instructions: (s) => `Who is the sales rep in the CRM for the customer who opened helpdesk ticket ${s.helpdesk.tickets[1].number}? Answer with the rep's name.`,
  worlds: ["helpdesk", "crm"],
  difficulty: "medium",
  tags: ["across apps", "question"],
  kind: "answer",
  checks: (g: G) => {
    const v = value(g.start);
    return [check("the right answer", sameText(g.answer, String(v)), `the answer is ${v}`)];
  },
  allowed: () => false,
  perfect: async ({ start }) => String(value(start)),
});
