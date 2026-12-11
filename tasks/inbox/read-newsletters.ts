import { after, answered, changedOnly, check, inbox, isSent, newest, numberIn, sameText, sent, task, type Inbox } from "./_lib.ts";

const targets = (b: Inbox) => inbox(b).filter((m) => m.from === "news@saasweekly.example");

export default task({
  id: "read-newsletters",
  title: "Mark newsletters read",
  instructions: () => "Mark every unread newsletter (from news@saasweekly.example) as read, and move them to the archive.",
  seed: "messy",
  difficulty: "easy",
  tags: ["folders"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const ok = want.filter((m) => { const a = after(g, m.id); return a.folder === "archive" && a.read; });
    return [check(`all ${want.length} done`, want.length > 0 && ok.length === want.length, `${ok.length} of ${want.length}`)];
  },
  allowed: (c, g) => changedOnly(c, targets(g.start).map((m) => m.id), ["folder", "read"]) || false,
  perfect: async ({ start, act }) => {
    for (const m of targets(start)) {
      await act("mark_read", { message_id: m.id, read: true });
      await act("move_message", { message_id: m.id, folder: "archive" });
    }
  },
});
