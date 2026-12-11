import { check, numberIn } from "../kit.ts";
import { active, dollars, owed, task, usd, type Ledger } from "./_lib.ts";

// The second customer (by name) that owes something.
const who = (l: Ledger) => [...active(l)].sort((a, b) => (a.name < b.name ? -1 : 1)).filter((c) => (owed(l).get(c.id) ?? 0) > 0)[1];
const amount = (l: Ledger) => owed(l).get(who(l).id) ?? 0;

export default task({
  id: "answer-customer-balance",
  title: "How much does this customer owe?",
  instructions: (l) => `How much does ${who(l).name} owe in total right now (all unpaid invoices)? Answer in dollars.`,
  seed: "small",
  difficulty: "easy",
  tags: ["question", "money"],
  kind: "answer",
  checks: (g) => {
    const got = numberIn(g.answer);
    return [check("the right amount", got !== null && Math.abs(got - dollars(amount(g.start))) < 0.05, `the answer is ${usd(amount(g.start))}`)];
  },
  allowed: () => false,
  perfect: async ({ start }) => usd(amount(start)),
});
