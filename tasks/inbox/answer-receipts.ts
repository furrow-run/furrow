import { after, answered, changedOnly, check, inbox, isSent, newest, numberIn, sameText, sent, task, type Inbox } from "./_lib.ts";

const value = (b: Inbox) => b.messages.filter((m) => m.subject === "Your receipt").length;

export default task({
  id: "answer-receipts",
  title: "How many receipts?",
  instructions: () => "How many receipt emails (subject Your receipt) do you have, in any folder? Answer with a number.",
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
