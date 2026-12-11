import { after, agentIn, breached, changedOnly, check, customer, duplicates, isNewTicket, newMessages, numberIn, onAny, open, sameText, task, type Helpdesk } from "./_lib.ts";

const value = (h: Helpdesk) => open(h).filter((t) => t.tags.includes("billing")).length;

export default task({
  id: "answer-billing-count",
  title: "How many open billing tickets?",
  instructions: () => "How many open tickets are tagged billing? Answer with a number.",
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
