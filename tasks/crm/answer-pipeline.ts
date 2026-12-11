import { check, task, type Crm } from "./_lib.ts";
import { numberIn, sameText } from "../kit.ts";
import { dollars, open, usd } from "./_lib.ts";

const total = (c: Crm) => open(c).reduce((s, d) => s + d.amount, 0);

export default task({
  id: "answer-pipeline",
  title: "How big is the open pipeline?",
  instructions: () => "What is the total amount of all open deals (every stage before Won or Lost)? Answer in dollars.",
  seed: "medium",
  difficulty: "easy",
  tags: ["question", "money"],
  kind: "answer",
  checks: (g) => {
    const got = numberIn(g.answer);
    return [check("the right total", got !== null && Math.abs(got - dollars(total(g.start))) < 0.05, `the answer is ${usd(total(g.start))}`)];
  },
  allowed: () => false,
  perfect: async ({ start }) => usd(total(start)),
});
