import { check, task, type Crm } from "./_lib.ts";
import { numberIn, sameText } from "../kit.ts";
import { open } from "./_lib.ts";

const rep = (c: Crm) => c.owners[2];
const count = (c: Crm) => open(c).filter((d) => d.ownerId === rep(c).id).length;

export default task({
  id: "answer-rep-open-deals",
  title: "How many open deals does this rep have?",
  instructions: (c) => `How many open deals does ${rep(c).name} own? Answer with a number.`,
  seed: "medium",
  difficulty: "easy",
  tags: ["question"],
  kind: "answer",
  checks: (g) => [check("the right count", numberIn(g.answer) === count(g.start), `the answer is ${count(g.start)}`)],
  allowed: () => false,
  perfect: async ({ start }) => String(count(start)),
});
