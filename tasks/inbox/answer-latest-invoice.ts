import { after, answered, changedOnly, check, inbox, isSent, newest, numberIn, sameText, sent, task, type Inbox } from "./_lib.ts";

const value = (b: Inbox) => newest(b.messages.filter((m) => m.subject.startsWith("Invoice"))).subject.replace(/\D/g, "");

export default task({
  id: "answer-latest-invoice",
  title: "What's the newest vendor invoice?",
  instructions: () => "What is the number of the newest vendor invoice you were emailed (like 4012)? Answer with the number.",
  seed: "medium",
  difficulty: "easy",
  tags: ["question"],
  kind: "answer",
  checks: (g) => {
    const v = value(g.start);
    return [check("the right answer", numberIn(g.answer) === Number(v), `the answer is ${v}`)];
  },
  allowed: () => false,
  perfect: async ({ start }) => String(value(start)),
});
