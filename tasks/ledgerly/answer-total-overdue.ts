import { check, numberIn } from "../kit.ts";
import { dollars, m, overdue, task, usd, type Ledger } from "./_lib.ts";

const total = (l: Ledger) => overdue(l).reduce((s, i) => s + m(l, i).balance, 0);

export default task({
  id: "answer-total-overdue",
  title: "How much is overdue?",
  instructions: () => "What is the total amount overdue right now, across all customers? Answer in dollars.",
  seed: "medium",
  difficulty: "medium",
  tags: ["question", "analysis", "money"],
  kind: "answer",
  checks: (g) => {
    const got = numberIn(g.answer);
    return [check("the right total", got !== null && Math.abs(got - dollars(total(g.start))) < 0.05, `the answer is ${usd(total(g.start))}`)];
  },
  allowed: () => false,
  perfect: async ({ start }) => usd(total(start)),
});
