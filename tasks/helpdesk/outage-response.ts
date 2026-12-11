import { after, agentIn, breached, changedOnly, check, customer, duplicates, isNewTicket, newMessages, numberIn, onAny, open, sameText, task, type Helpdesk } from "./_lib.ts";

const targets = (h: Helpdesk) => open(h).filter((t) => t.tags.includes("outage"));

export default task({
  id: "outage-response",
  title: "Respond to outages",
  instructions: () => "Every open outage ticket: answer it with the Known outage macro and make it urgent.",
  seed: "medium",
  difficulty: "medium",
  tags: ["macros", "priority"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const ok = want.filter((t) => { const a = after(g, t.id); return a.priority === "urgent" && a.messages.some((m) => /aware of the outage/i.test(m.body)); });
    return [check(`all ${want.length} tickets done`, want.length > 0 && ok.length === want.length, `${ok.length} of ${want.length} done`)];
  },
  allowed: (c, g) => onAny(c, targets(g.start).map((t) => t.id), ["messages", "status", "tags", "priority", "dueAt"]),
  perfect: async ({ start, act }) => {
    for (const t of targets(start)) {
      await act("apply_macro", { ticket_id: t.id, macro_id: "mc_outage" });
      await act("set_priority", { ticket_id: t.id, priority: "urgent" });
    }
  },
});
