import { after, answered, changedOnly, check, inbox, isSent, newest, numberIn, sameText, sent, task, type Inbox } from "./_lib.ts";

const value = (b: Inbox) => b.messages.filter((m) => m.subject.startsWith("Invoice")).length * 1240;

export default task({
  id: "answer-invoice-total",
  title: "How much do the vendor invoices add up to?",
  instructions: () => "Add up the amounts due on every vendor invoice email (subject starts with Invoice). Answer in dollars.",
  seed: "medium",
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
