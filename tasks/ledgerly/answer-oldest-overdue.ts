import { check } from "../kit.ts";
import { m, overdue, task, type Ledger } from "./_lib.ts";

// Every invoice tied for the most days overdue counts as right.
const longest = (l: Ledger) => {
  const max = Math.max(...overdue(l).map((i) => m(l, i).daysOverdue));
  return overdue(l).filter((i) => m(l, i).daysOverdue === max);
};

export default task({
  id: "answer-oldest-overdue",
  title: "Which invoice is overdue the longest?",
  instructions: () => "Which invoice has been overdue the longest? Answer with its invoice number (like INV-1001).",
  seed: "small",
  difficulty: "easy",
  tags: ["question", "dates"],
  kind: "answer",
  checks: (g) => {
    const want = longest(g.start).map((i) => i.number);
    const said = (g.answer ?? "").toUpperCase().match(/INV-\d+/g) ?? [];
    return [check("the right invoice", said.length > 0 && said.every((n) => want.includes(n)), `the answer is ${want.join(" or ")}`)];
  },
  allowed: () => false,
  perfect: async ({ start }) => longest(start)[0].number,
});
