import { after, agentIn, breached, changedOnly, check, customer, duplicates, isNewTicket, newMessages, numberIn, onAny, open, sameText, task, type Helpdesk } from "./_lib.ts";

const value = (h: Helpdesk) => open(h).filter((t) => !t.assigneeId).length;

export default task({
  id: "answer-unassigned",
  title: "How many open tickets have nobody?",
  instructions: () => "How many open tickets have nobody assigned? Answer with a number.",
  seed: "messy",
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
