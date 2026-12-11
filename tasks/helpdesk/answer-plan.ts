import { after, agentIn, breached, changedOnly, check, customer, duplicates, isNewTicket, newMessages, numberIn, onAny, open, sameText, task, type Helpdesk } from "./_lib.ts";

const value = (h: Helpdesk) => h.customers[1].plan;

export default task({
  id: "answer-plan",
  title: "What plan is this customer on?",
  instructions: (h) => `What plan is ${h.customers[1].name} on? Answer free, pro or enterprise.`,
  seed: "small",
  difficulty: "easy",
  tags: ["question"],
  kind: "answer",
  checks: (g) => {
    const v = value(g.start);
    return [check("the right answer", sameText(g.answer, String(v)), `the answer is ${v}`)];
  },
  allowed: () => false,
  perfect: async ({ start }) => String(value(start)),
});
