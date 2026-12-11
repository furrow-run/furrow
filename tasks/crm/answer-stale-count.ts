import { check, task, type Crm } from "./_lib.ts";
import { numberIn, sameText } from "../kit.ts";
import { staleDeals } from "./_lib.ts";

export default task({
  id: "answer-stale-count",
  title: "How many deals went quiet?",
  instructions: () => "How many open deals have had no activity for 30 days or more? Answer with a number.",
  seed: "messy",
  difficulty: "medium",
  tags: ["question", "dates"],
  kind: "answer",
  checks: (g) => [check("the right count", numberIn(g.answer) === staleDeals(g.start).length, `the answer is ${staleDeals(g.start).length}`)],
  allowed: () => false,
  perfect: async ({ start }) => String(staleDeals(start).length),
});
