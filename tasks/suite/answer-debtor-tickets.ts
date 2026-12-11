import { added, check, crmContact, fieldsOnly, hdCustomer, ledgerCustomer, m, newOf, numberIn, sameText, sentMail, task, usd, type G, type Suite } from "./_lib.ts";

const value = (s: Suite) => (() => { const owed = new Map<string, number>(); for (const i of s.ledgerly.invoices) { const mm = m(s.ledgerly, i); if (["open", "overdue"].includes(mm.state)) owed.set(i.customerId, (owed.get(i.customerId) ?? 0) + mm.balance); } const id = [...owed.entries()].sort((a, b) => b[1] - a[1])[0][0]; const email = s.ledgerly.customers.find((c) => c.id === id)!.email; const hc = hdCustomer(s, email); return s.helpdesk.tickets.filter((t) => t.customerId === hc.id && ["new", "open", "pending"].includes(t.status)).length; })();

export default task({
  id: "answer-debtor-tickets",
  title: "How many tickets does our biggest debtor have open?",
  instructions: (s) => "Which customer owes us the most in Ledgerly, and how many open helpdesk tickets do they have? Answer with the number of tickets.",
  worlds: ["ledgerly", "helpdesk"],
  difficulty: "hard",
  tags: ["across apps", "question"],
  kind: "answer",
  checks: (g: G) => {
    const v = value(g.start);
    return [check("the right answer", numberIn(g.answer) !== null && Math.abs(numberIn(g.answer)! - Number(v)) < 0.05, `the answer is ${v}`)];
  },
  allowed: () => false,
  perfect: async ({ start }) => String(value(start)),
});
