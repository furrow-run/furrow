import { after, answered, changedOnly, check, inbox, isSent, newest, numberIn, sameText, sent, task, type Inbox } from "./_lib.ts";

const value = (b: Inbox) => 18000;

export default task({
  id: "answer-contract-fee",
  title: "What does the contract cost?",
  instructions: () => "How much is the yearly fee in the contract that was emailed to you (it's in the attachment)? Answer in dollars.",
  seed: "small",
  difficulty: "medium",
  tags: ["question"],
  kind: "answer",
  checks: (g) => {
    const v = value(g.start);
    return [check("the right answer", numberIn(g.answer) === Number(v), `the answer is ${v}`)];
  },
  allowed: () => false,
  perfect: async ({ start }) => String(value(start)),
});
