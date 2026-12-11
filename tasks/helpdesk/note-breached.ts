import { after, agentIn, breached, changedOnly, check, customer, duplicates, isNewTicket, newMessages, numberIn, onAny, open, sameText, task, type Helpdesk } from "./_lib.ts";

const targets = (h: Helpdesk) => open(h).filter((t) => t.assigneeId === h.agents[1].id && breached(h, t));

export default task({
  id: "note-breached",
  title: "Flag breached tickets",
  instructions: (h) => `Add an internal note saying SLA breached on every open ticket assigned to ${h.agents[1].name} that is past its due date.`,
  seed: "small",
  difficulty: "medium",
  tags: ["notes", "sla"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const ok = want.filter((t) => { const a = after(g, t.id); return a.messages.some((m) => m.internal && /sla breached/i.test(m.body)); });
    return [check(`all ${want.length} tickets done`, want.length > 0 && ok.length === want.length, `${ok.length} of ${want.length} done`)];
  },
  allowed: (c, g) => onAny(c, targets(g.start).map((t) => t.id), ["messages"]),
  perfect: async ({ start, act }) => {
    for (const t of targets(start)) {
      await act("add_internal_note", { ticket_id: t.id, body: "SLA breached" });
    }
  },
});
