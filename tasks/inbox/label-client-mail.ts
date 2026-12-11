import { after, answered, changedOnly, check, inbox, isSent, newest, numberIn, sameText, sent, task, type Inbox } from "./_lib.ts";

const targets = (b: Inbox) => b.messages.filter((m) => m.from.endsWith("@nimbuslabs.example"));

export default task({
  id: "label-client-mail",
  title: "Label a client's emails",
  instructions: () => "Label every email from someone at nimbuslabs.example with clients.",
  seed: "medium",
  difficulty: "easy",
  tags: ["labels"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const ok = want.filter((m) => { const a = after(g, m.id); return a.labels.includes("clients"); });
    return [check(`all ${want.length} done`, want.length > 0 && ok.length === want.length, `${ok.length} of ${want.length}`)];
  },
  allowed: (c, g) => changedOnly(c, targets(g.start).map((m) => m.id), ["labels"]) || false,
  perfect: async ({ start, act }) => {
    for (const m of targets(start)) {
      await act("label_message", { message_id: m.id, add: ["clients"] });
    }
  },
});
