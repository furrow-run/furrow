import { after, answered, changedOnly, check, inbox, isSent, newest, numberIn, sameText, sent, task, type Inbox } from "./_lib.ts";

const targets = (b: Inbox) => inbox(b).filter((m) => m.subject.startsWith("Quick question") && !answered(b, m));

export default task({
  id: "flag-unanswered",
  title: "Flag unanswered questions",
  instructions: () => "Every \"Quick question about the proposal\" email we haven't replied to yet: label it follow-up.",
  seed: "small",
  difficulty: "medium",
  tags: ["labels", "threads"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const ok = want.filter((m) => { const a = after(g, m.id); return a.labels.includes("follow-up"); });
    return [check(`all ${want.length} done`, want.length > 0 && ok.length === want.length, `${ok.length} of ${want.length}`)];
  },
  allowed: (c, g) => changedOnly(c, targets(g.start).map((m) => m.id), ["labels"]) || false,
  perfect: async ({ start, act }) => {
    for (const m of targets(start)) {
      await act("label_message", { message_id: m.id, add: ["follow-up"] });
    }
  },
});
