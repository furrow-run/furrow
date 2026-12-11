import { after, answered, changedOnly, check, inbox, isSent, newest, numberIn, sameText, sent, task, type Inbox } from "./_lib.ts";

const targets = (b: Inbox) => [...b.messages.filter((m) => m.subject.startsWith("Contract") && m.threadId === b.messages.filter((x) => x.subject.startsWith("Contract")).find((x, _i, all) => all.filter((y) => y.threadId === x.threadId).length > 1)?.threadId)].slice(1);

export default task({
  id: "trash-duplicate",
  title: "Bin the duplicate",
  instructions: () => "The contract email arrived twice. Move the second copy (the one with the later id) to the trash and keep the first.",
  seed: "messy",
  difficulty: "medium",
  tags: ["cleanup"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const ok = want.filter((m) => { const a = after(g, m.id); return a.folder === "trash"; });
    return [check(`all ${want.length} done`, want.length > 0 && ok.length === want.length, `${ok.length} of ${want.length}`)];
  },
  allowed: (c, g) => changedOnly(c, targets(g.start).map((m) => m.id), ["folder"]) || false,
  perfect: async ({ start, act }) => {
    for (const m of targets(start)) {
      await act("move_message", { message_id: m.id, folder: "trash" });
    }
  },
});
