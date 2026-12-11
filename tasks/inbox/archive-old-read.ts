import { after, answered, changedOnly, check, inbox, isSent, newest, numberIn, sameText, sent, task, type Inbox } from "./_lib.ts";

const targets = (b: Inbox) => inbox(b).filter((m) => m.read && m.at < "2026-06-10");

export default task({
  id: "archive-old-read",
  title: "Archive old read mail",
  instructions: () => "Move every email in the inbox that you've already read and that arrived before 2026-06-10 to the archive.",
  seed: "medium",
  difficulty: "medium",
  tags: ["folders", "dates"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const ok = want.filter((m) => { const a = after(g, m.id); return a.folder === "archive"; });
    return [check(`all ${want.length} done`, want.length > 0 && ok.length === want.length, `${ok.length} of ${want.length}`)];
  },
  allowed: (c, g) => changedOnly(c, targets(g.start).map((m) => m.id), ["folder"]) || false,
  perfect: async ({ start, act }) => {
    for (const m of targets(start)) {
      await act("move_message", { message_id: m.id, folder: "archive" });
    }
  },
});
