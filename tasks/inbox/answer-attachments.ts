import { after, answered, changedOnly, check, inbox, isSent, newest, numberIn, sameText, sent, task, type Inbox } from "./_lib.ts";

const value = (b: Inbox) => b.messages.filter((m) => m.attachments.length > 0).length;

export default task({
  id: "answer-attachments",
  title: "How many emails have attachments?",
  instructions: () => "How many emails (any folder) have an attachment? Answer with a number.",
  seed: "small",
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
