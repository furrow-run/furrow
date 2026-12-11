import { after, agentIn, breached, changedOnly, check, customer, duplicates, isNewTicket, newMessages, numberIn, onAny, open, sameText, task, type Helpdesk } from "./_lib.ts";

const targets = (h: Helpdesk) => h.tickets.filter((t) => t.status === "pending" && !t.mergedInto && t.createdAt < "2026-06-15");

export default task({
  id: "solve-old-pending",
  title: "Solve tickets waiting too long",
  instructions: () => "Pending tickets opened before 2026-06-15 never got an answer from the customer. Set each one to solved.",
  seed: "medium",
  difficulty: "easy",
  tags: ["status", "dates"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const ok = want.filter((t) => { const a = after(g, t.id); return a.status === "solved"; });
    return [check(`all ${want.length} tickets done`, want.length > 0 && ok.length === want.length, `${ok.length} of ${want.length} done`)];
  },
  allowed: (c, g) => onAny(c, targets(g.start).map((t) => t.id), ["status"]),
  perfect: async ({ start, act }) => {
    for (const t of targets(start)) {
      await act("set_status", { ticket_id: t.id, status: "solved" });
    }
  },
});
