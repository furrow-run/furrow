import { after, agentIn, breached, changedOnly, check, customer, duplicates, isNewTicket, newMessages, numberIn, onAny, open, sameText, task, type Helpdesk } from "./_lib.ts";

const targets = (h: Helpdesk) => h.tickets.filter((t) => t.status === "new" && t.tags.includes("bug"));

export default task({
  id: "bugs-to-tech",
  title: "Send new bug reports to tech",
  instructions: () => "Give every ticket that is still new and tagged bug to the tech agent.",
  seed: "medium",
  difficulty: "easy",
  tags: ["assignment"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const ok = want.filter((t) => { const a = after(g, t.id); return a.assigneeId === agentIn(g.start, "tech").id; });
    return [check(`all ${want.length} tickets done`, want.length > 0 && ok.length === want.length, `${ok.length} of ${want.length} done`)];
  },
  allowed: (c, g) => onAny(c, targets(g.start).map((t) => t.id), ["assigneeId", "status"]),
  perfect: async ({ start, act }) => {
    for (const t of targets(start)) {
      await act("assign_ticket", { ticket_id: t.id, agent_id: agentIn(start, "tech").id });
    }
  },
});
