import { after, answered, changedOnly, check, inbox, isSent, newest, numberIn, sameText, sent, task, type Inbox } from "./_lib.ts";

const targets = (b: Inbox) => b.messages.filter((m) => m.subject.startsWith("Contract"));

export default task({
  id: "make-label",
  title: "Make a label and use it",
  instructions: () => 'Make a label called contracts and put it on every contract email.',
  seed: "small",
  difficulty: "easy",
  tags: ["labels"],
  kind: "change",
  checks: (g) => [
    check("the label exists", g.end.labels.includes("contracts"), "no contracts label"),
    check("every contract email has it", targets(g.start).every((m) => after(g, m.id).labels.includes("contracts")), "some don't"),
  ],
  allowed: (c, g) => (c.collection === "labels" && c.kind === "changed") || changedOnly(c, targets(g.start).map((m) => m.id), ["labels"]),
  perfect: async ({ start, act }) => {
    await act("create_label", { name: "contracts" });
    for (const m of targets(start)) await act("label_message", { message_id: m.id, add: ["contracts"] });
  },
});
