import { after, answered, changedOnly, check, inbox, isSent, newest, numberIn, sameText, sent, task, type Inbox } from "./_lib.ts";

const targets = (b: Inbox) => inbox(b).filter((m) => m.subject.startsWith("Quick question") && !answered(b, m));

export default task({
  id: "answer-onboarding",
  title: "Answer the proposal questions",
  instructions: () => 'Reply to every "Quick question about the proposal" email we haven\'t answered yet: "Yes, onboarding is included in the price."',
  seed: "medium",
  difficulty: "medium",
  tags: ["replies", "threads"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const r = sent(g);
    return [
      check(`all ${want.length} answered`, want.length > 0 && want.every((m) => r.some((x) => x.threadId === m.threadId && /onboarding is included/i.test(x.body))), "some weren't"),
      check("no double replies or replies to answered ones", r.length === want.length, `${r.length} replies for ${want.length}`),
    ];
  },
  allowed: (c) => isSent(c),
  perfect: async ({ start, act }) => {
    for (const m of targets(start)) await act("reply", { message_id: m.id, body: "Yes, onboarding is included in the price." });
  },
});
