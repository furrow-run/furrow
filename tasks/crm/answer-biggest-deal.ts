import { check, task, type Crm } from "./_lib.ts";
import { numberIn, sameText } from "../kit.ts";
import { open } from "./_lib.ts";

const biggest = (c: Crm) => [...open(c)].sort((a, b) => b.amount - a.amount || (a.id < b.id ? -1 : 1))[0];

export default task({
  id: "answer-biggest-deal",
  title: "What's the biggest open deal?",
  instructions: () => "Which open deal has the largest amount? Answer with the deal's name.",
  seed: "small",
  difficulty: "easy",
  tags: ["question"],
  kind: "answer",
  checks: (g) => [check("the right deal", sameText(g.answer, biggest(g.start).name), `the answer is ${biggest(g.start).name}`)],
  allowed: () => false,
  perfect: async ({ start }) => biggest(start).name,
});
