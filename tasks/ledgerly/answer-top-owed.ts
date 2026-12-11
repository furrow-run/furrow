import { check, sameText } from "../kit.ts";
import { task, topOwer } from "./_lib.ts";

export default task({
  id: "answer-top-owed",
  title: "Who owes the most?",
  instructions: () => "Which customer owes the most money right now (all their unpaid invoices, overdue or not)? Answer with the customer's name.",
  seed: "medium",
  difficulty: "easy",
  tags: ["question", "analysis"],
  kind: "answer",
  checks: (g) => [check("named the right customer", sameText(g.answer, topOwer(g.start).name), `the answer is ${topOwer(g.start).name}`)],
  allowed: () => false,
  perfect: async ({ start }) => topOwer(start).name,
});
