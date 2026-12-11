import { check, numberIn } from "../kit.ts";
import { overdue, task } from "./_lib.ts";

export default task({
  id: "answer-count-overdue",
  title: "How many invoices are overdue?",
  instructions: () => "How many invoices are overdue right now? Answer with a number.",
  seed: "small",
  difficulty: "easy",
  tags: ["question", "filtering"],
  kind: "answer",
  checks: (g) => [check("the right count", numberIn(g.answer) === overdue(g.start).length, `the answer is ${overdue(g.start).length}`)],
  allowed: () => false,
  perfect: async ({ start }) => String(overdue(start).length),
});
