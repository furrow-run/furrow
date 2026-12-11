import { check, task, type Crm } from "./_lib.ts";
import { numberIn, sameText } from "../kit.ts";

const top = (c: Crm) => {
  const sum = new Map<string, number>();
  for (const d of c.deals.filter((x) => x.stage === "won" && x.ownerId)) sum.set(d.ownerId!, (sum.get(d.ownerId!) ?? 0) + d.amount);
  const [id] = [...sum.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
  return c.owners.find((o) => o.id === id)!;
};

export default task({
  id: "answer-top-rep",
  title: "Who won the most?",
  instructions: () => "Which rep has won the most money (add up the amounts of their Won deals)? Answer with their name.",
  seed: "medium",
  difficulty: "medium",
  tags: ["question", "analysis"],
  kind: "answer",
  checks: (g) => [check("the right rep", sameText(g.answer, top(g.start).name), `the answer is ${top(g.start).name}`)],
  allowed: () => false,
  perfect: async ({ start }) => top(start).name,
});
