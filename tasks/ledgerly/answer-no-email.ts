import { check, numberIn } from "../kit.ts";
import { active, task, type Ledger } from "./_lib.ts";

const count = (l: Ledger) => active(l).filter((c) => !c.email).length;

export default task({
  id: "answer-no-email",
  title: "How many customers have no email?",
  instructions: () => "How many customers have no email address on file? Answer with a number.",
  seed: "messy",
  difficulty: "easy",
  tags: ["question", "customers"],
  kind: "answer",
  checks: (g) => [check("the right count", numberIn(g.answer) === count(g.start), `the answer is ${count(g.start)}`)],
  allowed: () => false,
  perfect: async ({ start }) => String(count(start)),
});
