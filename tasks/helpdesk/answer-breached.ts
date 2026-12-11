import { after, agentIn, breached, changedOnly, check, customer, duplicates, isNewTicket, newMessages, numberIn, onAny, open, sameText, task, type Helpdesk } from "./_lib.ts";

const value = (h: Helpdesk) => open(h).filter((t) => breached(h, t)).length;

export default task({
  id: "answer-breached",
  title: "How many tickets are past due?",
  instructions: () => "How many open tickets are past their due date? Answer with a number.",
  seed: "medium",
  difficulty: "easy",
  tags: ["question"],
  kind: "answer",
  checks: (g) => {
    const v = value(g.start);
    return [check("the right answer", numberIn(g.answer) === v, `the answer is ${v}`)];
  },
  allowed: () => false,
  perfect: async ({ start }) => String(value(start)),
});
