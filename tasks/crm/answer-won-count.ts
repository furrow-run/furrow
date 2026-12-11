import { check, task, type Crm } from "./_lib.ts";
import { numberIn, sameText } from "../kit.ts";

const count = (c: Crm) => c.deals.filter((d) => d.stage === "won" && (d.closedAt ?? "") >= "2026-04-01").length;

export default task({
  id: "answer-won-count",
  title: "How many deals did we win this quarter?",
  instructions: () => "How many deals were won since 2026-04-01 (their close date on or after that day)? Answer with a number.",
  seed: "medium",
  difficulty: "medium",
  tags: ["question", "dates"],
  kind: "answer",
  checks: (g) => [check("the right count", numberIn(g.answer) === count(g.start), `the answer is ${count(g.start)}`)],
  allowed: () => false,
  perfect: async ({ start }) => String(count(start)),
});
