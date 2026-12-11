import { after, answered, changedOnly, check, inbox, isSent, newest, numberIn, sameText, sent, task, type Inbox } from "./_lib.ts";

const value = (b: Inbox) => newest(b.messages.filter((m) => m.subject === "Can we move our call?")).from;

export default task({
  id: "answer-who-moved",
  title: "Who asked to move a call?",
  instructions: () => "Who sent the most recent \"Can we move our call?\" email? Answer with their email address.",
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
