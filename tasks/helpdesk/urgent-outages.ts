import { after, agentIn, breached, changedOnly, check, customer, duplicates, isNewTicket, newMessages, numberIn, onAny, open, sameText, task, type Helpdesk } from "./_lib.ts";

const targets = (h: Helpdesk) => open(h).filter((t) => t.tags.includes("outage") && t.priority !== "urgent");

export default task({
  id: "urgent-outages",
  title: "Outages are urgent",
  instructions: () => "Some outage tickets were filed with the wrong priority. Make every open ticket tagged outage urgent.",
  seed: "messy",
  difficulty: "easy",
  tags: ["priority"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const ok = want.filter((t) => { const a = after(g, t.id); return a.priority === "urgent"; });
    return [check(`all ${want.length} tickets done`, want.length > 0 && ok.length === want.length, `${ok.length} of ${want.length} done`)];
  },
  allowed: (c, g) => onAny(c, targets(g.start).map((t) => t.id), ["priority", "dueAt"]),
  perfect: async ({ start, act }) => {
    for (const t of targets(start)) {
      await act("set_priority", { ticket_id: t.id, priority: "urgent" });
    }
  },
});
