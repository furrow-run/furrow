import { after, agentIn, breached, changedOnly, check, customer, duplicates, isNewTicket, newMessages, numberIn, onAny, open, sameText, task, type Helpdesk } from "./_lib.ts";

const value = (h: Helpdesk) => (() => { const n = (id: string) => open(h).filter((t) => t.assigneeId === id).length; return [...h.agents].sort((a, b) => n(b.id) - n(a.id) || (a.id < b.id ? -1 : 1))[0].name; })();

export default task({
  id: "answer-agent-load",
  title: "Who has the most open tickets?",
  instructions: () => "Which agent has the most open tickets assigned? Answer with their name.",
  seed: "medium",
  difficulty: "medium",
  tags: ["question"],
  kind: "answer",
  checks: (g) => {
    const v = value(g.start);
    return [check("the right answer", sameText(g.answer, String(v)), `the answer is ${v}`)];
  },
  allowed: () => false,
  perfect: async ({ start }) => String(value(start)),
});
