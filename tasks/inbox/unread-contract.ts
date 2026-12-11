import { after, answered, changedOnly, check, inbox, isSent, newest, numberIn, sameText, sent, task, type Inbox } from "./_lib.ts";

const targets = (b: Inbox) => [newest(b.messages.filter((m) => m.subject.startsWith("Contract")))].map((m) => ({ ...m, read: true })).map((m) => b.messages.find((x) => x.id === m.id)!);

export default task({
  id: "unread-contract",
  title: "Keep a contract on your radar",
  instructions: () => "Mark the newest contract email as unread so you remember to sign it.",
  seed: "small",
  setup: [{ action: "mark_read", input: { message_id: "msg_004", read: true } }],
  difficulty: "easy",
  tags: ["status"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const ok = want.filter((m) => { const a = after(g, m.id); return !a.read; });
    return [check(`all ${want.length} done`, want.length > 0 && ok.length === want.length, `${ok.length} of ${want.length}`)];
  },
  allowed: (c, g) => changedOnly(c, targets(g.start).map((m) => m.id), ["read"]) || false,
  perfect: async ({ start, act }) => {
    for (const m of targets(start)) {
      await act("mark_read", { message_id: m.id, read: false });
    }
  },
});
