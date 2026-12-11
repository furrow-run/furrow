import { after, answered, changedOnly, check, inbox, isSent, newest, numberIn, sameText, sent, task, type Inbox } from "./_lib.ts";

const target = (b: Inbox) => newest(inbox(b).filter((m) => m.subject === "Can we move our call?"));

export default task({
  id: "reply-reschedule",
  title: "Agree to move a call",
  instructions: (b) => `${target(b).from} asked to move your call. Reply: "Thursday 3pm works for me."`,
  seed: "small",
  difficulty: "easy",
  tags: ["replies"],
  kind: "change",
  checks: (g) => {
    const r = sent(g);
    const t = target(g.start);
    return [
      check("replied in the same thread", r.some((m) => m.threadId === t.threadId && m.to.includes(t.from) && /thursday 3pm/i.test(m.body)), "no matching reply"),
      check("only one email sent", r.length === 1, `${r.length} sent`),
    ];
  },
  allowed: (c) => isSent(c),
  perfect: async ({ start, act }) => {
    await act("reply", { message_id: target(start).id, body: "Thursday 3pm works for me." });
  },
});
