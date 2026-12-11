import { after, agentIn, breached, changedOnly, check, customer, duplicates, isNewTicket, newMessages, numberIn, onAny, open, sameText, task, type Helpdesk } from "./_lib.ts";

const targets = (h: Helpdesk) => open(h).filter((t) => breached(h, t) && customer(h, t.customerId).plan === "enterprise");

export default task({
  id: "escalate-enterprise",
  title: "Escalate breached enterprise tickets",
  instructions: () => "Every open ticket from an enterprise customer that is past its due date: make it urgent and add an internal note saying Escalated.",
  seed: "medium",
  difficulty: "medium",
  tags: ["priority", "notes", "sla"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const ok = want.filter((t) => { const a = after(g, t.id); return a.priority === "urgent" && a.messages.some((m) => m.internal && /escalated/i.test(m.body)); });
    return [check(`all ${want.length} tickets done`, want.length > 0 && ok.length === want.length, `${ok.length} of ${want.length} done`)];
  },
  allowed: (c, g) => onAny(c, targets(g.start).map((t) => t.id), ["priority", "dueAt", "messages"]),
  perfect: async ({ start, act }) => {
    for (const t of targets(start)) {
      await act("set_priority", { ticket_id: t.id, priority: "urgent" });
      await act("add_internal_note", { ticket_id: t.id, body: "Escalated" });
    }
  },
});
