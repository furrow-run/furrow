import { after, agentIn, breached, changedOnly, check, customer, duplicates, isNewTicket, newMessages, numberIn, onAny, open, sameText, task, type Helpdesk } from "./_lib.ts";

const targets = (h: Helpdesk) => open(h).filter((t) => /charged twice/i.test(t.subject));

export default task({
  id: "refund-macro",
  title: "Answer double charges with the refund macro",
  instructions: () => "Every open ticket about being charged twice: we refunded them all. Answer each with the Refund issued macro.",
  seed: "small",
  difficulty: "easy",
  tags: ["macros"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const ok = want.filter((t) => { const a = after(g, t.id); return a.status === "solved" && a.tags.includes("refunded") && a.messages.some((m) => /refunded/i.test(m.body) && m.from === "agent"); });
    return [check(`all ${want.length} tickets done`, want.length > 0 && ok.length === want.length, `${ok.length} of ${want.length} done`)];
  },
  allowed: (c, g) => onAny(c, targets(g.start).map((t) => t.id), ["messages", "status", "tags"]),
  perfect: async ({ start, act }) => {
    for (const t of targets(start)) {
      await act("apply_macro", { ticket_id: t.id, macro_id: "mc_refund" });
    }
  },
});
