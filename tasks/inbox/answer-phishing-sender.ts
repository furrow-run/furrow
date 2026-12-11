import { after, answered, changedOnly, check, inbox, isSent, newest, numberIn, sameText, sent, task, type Inbox } from "./_lib.ts";

const value = (b: Inbox) => b.messages.find((m) => /verify your account/i.test(m.subject))!.from;

export default task({
  id: "answer-phishing-sender",
  title: "Who sent the phishing email?",
  instructions: () => "One email is a phishing attempt. What address did it come from?",
  seed: "messy",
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
