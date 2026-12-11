import { after, answered, changedOnly, check, inbox, isSent, newest, numberIn, sameText, sent, task, type Inbox } from "./_lib.ts";

const targets = (b: Inbox) => inbox(b).filter((m) => m.subject === "Your receipt");

export default task({
  id: "forward-receipts",
  title: "Send receipts to accounting",
  instructions: () => "Forward every receipt in the inbox to ap@birchlane.example.",
  seed: "small",
  difficulty: "medium",
  tags: ["forward"],
  kind: "change",
  checks: (g) => {
    const f = sent(g).filter((m) => m.to.includes("ap@birchlane.example"));
    const want = targets(g.start);
    return [check(`all ${want.length} receipts forwarded once`, want.length > 0 && f.length === want.length && want.every((m) => f.some((x) => x.body.includes(m.body))), `${f.length} forwarded for ${want.length}`)];
  },
  allowed: (c) => isSent(c),
  perfect: async ({ start, act }) => {
    for (const m of targets(start)) await act("forward", { message_id: m.id, to: ["ap@birchlane.example"] });
  },
});
