import { check, task, type Crm } from "./_lib.ts";
import { numberIn, sameText } from "../kit.ts";
import { open, REGIONS } from "./_lib.ts";

const topRegion = (c: Crm) => {
  const sum = (r: string) => open(c).filter((d) => c.companies.find((k) => k.id === d.companyId)?.region === r).reduce((s, d) => s + d.amount, 0);
  return [...REGIONS].sort((a, b) => sum(b) - sum(a))[0];
};

export default task({
  id: "answer-region-pipeline",
  title: "Which region has the most pipeline?",
  instructions: () => "Which region (West, Central, East or South, by the company's region) has the most money in open deals? Answer with the region.",
  seed: "medium",
  difficulty: "hard",
  tags: ["question", "analysis"],
  kind: "answer",
  checks: (g) => [check("the right region", sameText(g.answer, topRegion(g.start)), `the answer is ${topRegion(g.start)}`)],
  allowed: () => false,
  perfect: async ({ start }) => topRegion(start),
});
