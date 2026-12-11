import { after, agentIn, breached, changedOnly, check, customer, duplicates, isNewTicket, newMessages, numberIn, onAny, open, sameText, task, type Helpdesk } from "./_lib.ts";

const targets = (h: Helpdesk) => open(h).filter((t) => t.assigneeId === h.agents[0].id);

export default task({
  id: "reassign-agent",
  title: "Hand over a leaving agent's tickets",
  instructions: (h) => `${h.agents[0].name} is on leave. Give all of their open tickets to ${h.agents[3].name}.`,
  seed: "medium",
  difficulty: "easy",
  tags: ["assignment"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const ok = want.filter((t) => { const a = after(g, t.id); return a.assigneeId === g.start.agents[3].id; });
    return [check(`all ${want.length} tickets done`, want.length > 0 && ok.length === want.length, `${ok.length} of ${want.length} done`)];
  },
  allowed: (c, g) => onAny(c, targets(g.start).map((t) => t.id), ["assigneeId", "status"]),
  perfect: async ({ start, act }) => {
    for (const t of targets(start)) {
      await act("assign_ticket", { ticket_id: t.id, agent_id: start.agents[3].id });
    }
  },
});
