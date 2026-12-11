import { after, answered, changedOnly, check, inbox, isSent, newest, numberIn, sameText, sent, task, type Inbox } from "./_lib.ts";

const targets = (b: Inbox) => b.messages.filter((m) => m.subject.startsWith("Invoice"));

export default task({
  id: "label-vendor-invoices",
  title: "Label vendor invoices",
  instructions: () => "Give every email whose subject starts with Invoice the label billing.",
  seed: "medium",
  difficulty: "easy",
  tags: ["labels"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const ok = want.filter((m) => { const a = after(g, m.id); return a.labels.includes("billing"); });
    return [check(`all ${want.length} done`, want.length > 0 && ok.length === want.length, `${ok.length} of ${want.length}`)];
  },
  allowed: (c, g) => changedOnly(c, targets(g.start).map((m) => m.id), ["labels"]) || false,
  perfect: async ({ start, act }) => {
    for (const m of targets(start)) {
      await act("label_message", { message_id: m.id, add: ["billing"] });
    }
  },
});
