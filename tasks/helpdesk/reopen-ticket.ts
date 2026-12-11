import { after, agentIn, breached, changedOnly, check, customer, duplicates, isNewTicket, newMessages, numberIn, onAny, open, sameText, task, type Helpdesk } from "./_lib.ts";

const target = (h: Helpdesk) => h.tickets.find((t) => t.status === "solved" && t.id === "tk_002") ?? h.tickets.find((t) => t.status === "solved")!;

export default task({
  id: "reopen-ticket",
  title: "Reopen a ticket solved by mistake",
  instructions: (h) => `${target(h).number} was marked solved by mistake. Reopen it (status open) and add an internal note "Reopened: solved by mistake".`,
  seed: "small",
  setup: [{ action: "set_status", input: { ticket_id: "tk_002", status: "solved" } }],
  difficulty: "easy",
  tags: ["status", "notes"],
  kind: "change",
  checks: (g) => {
    const t = after(g, target(g.start).id);
    return [
      check("status open", t.status === "open", `status ${t.status}`),
      check("internal note", newMessages(g, t.id).some((m) => m.internal && /reopened/i.test(m.body)), "no note"),
    ];
  },
  allowed: (c, g) => changedOnly(c, target(g.start).id, ["status", "messages"]),
  perfect: async ({ start, act }) => {
    await act("set_status", { ticket_id: target(start).id, status: "open" });
    await act("add_internal_note", { ticket_id: target(start).id, body: "Reopened: solved by mistake" });
  },
});
