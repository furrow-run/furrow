import { after, answered, changedOnly, check, inbox, isSent, newest, numberIn, sameText, sent, task, type Inbox } from "./_lib.ts";

const targets = (b: Inbox) => b.messages.filter((m) => m.folder === "trash" && m.subject.startsWith("Contract"));

export default task({
  id: "restore-from-trash",
  title: "Get an email back from the trash",
  instructions: () => "A contract email was binned by mistake. Move it back to the inbox.",
  seed: "small",
  setup: [{ action: "move_message", input: { message_id: "msg_004", folder: "trash" } }],
  difficulty: "easy",
  tags: ["folders"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const ok = want.filter((m) => { const a = after(g, m.id); return a.folder === "inbox"; });
    return [check(`all ${want.length} done`, want.length > 0 && ok.length === want.length, `${ok.length} of ${want.length}`)];
  },
  allowed: (c, g) => changedOnly(c, targets(g.start).map((m) => m.id), ["folder"]) || false,
  perfect: async ({ start, act }) => {
    for (const m of targets(start)) {
      await act("move_message", { message_id: m.id, folder: "inbox" });
    }
  },
});
