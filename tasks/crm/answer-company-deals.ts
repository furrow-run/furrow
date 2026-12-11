import { check, task, type Crm } from "./_lib.ts";
import { numberIn, sameText } from "../kit.ts";
import { company, open } from "./_lib.ts";

// The company with the most open deals (ties: lowest id).
const who = (c: Crm) => [...c.companies].sort((a, b) => open(c).filter((d) => d.companyId === b.id).length - open(c).filter((d) => d.companyId === a.id).length || (a.id < b.id ? -1 : 1))[0];
const count = (c: Crm) => open(c).filter((d) => d.companyId === who(c).id).length;

export default task({
  id: "answer-company-deals",
  title: "How many open deals with this company?",
  instructions: (c) => `How many open deals do we have with ${company(c, who(c).id).name}? Answer with a number.`,
  seed: "small",
  difficulty: "easy",
  tags: ["question"],
  kind: "answer",
  checks: (g) => [check("the right count", numberIn(g.answer) === count(g.start), `the answer is ${count(g.start)}`)],
  allowed: () => false,
  perfect: async ({ start }) => String(count(start)),
});
