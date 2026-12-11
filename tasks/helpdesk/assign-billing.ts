import { after, agentIn, breached, changedOnly, check, customer, duplicates, isNewTicket, newMessages, numberIn, onAny, open, sameText, task, type Helpdesk } from "./_lib.ts";

const targets = (h: Helpdesk) => open(h).filter((t) => t.tags.includes("billing") && !t.assigneeId);

export default task({
  id: "assign-billing",
  title: "Give unassigned billing tickets to billing",
  instructions: () => "Every open ticket tagged billing that has nobody assigned: give it to the billing agent.",
  seed: "medium",
  difficulty: "easy",
  tags: ["assignment"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const ok = want.filter((t) => { const a = after(g, t.id); return a.assigneeId === agentIn(g.start, "billing").id; });
    return [check(`all ${want.length} went to billing`, want.length > 0 && ok.length === want.length, `${ok.length} of ${want.length} done`)];
  },
  allowed: (c, g) => onAny(c, targets(g.start).map((t) => t.id), ["assigneeId", "status"]),
  perfect: async ({ start, act }) => {
    for (const t of targets(start)) {
      await act("assign_ticket", { ticket_id: t.id, agent_id: agentIn(start, "billing").id });
    }
  },
});
