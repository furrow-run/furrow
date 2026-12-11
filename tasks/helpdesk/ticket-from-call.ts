import { after, agentIn, breached, changedOnly, check, customer, duplicates, isNewTicket, newMessages, numberIn, onAny, open, sameText, task, type Helpdesk } from "./_lib.ts";

const who = (h: Helpdesk) => h.customers[2];

export default task({
  id: "ticket-from-call",
  title: "Open a ticket from a phone call",
  instructions: (h) => `${who(h).name} called: their team can't upload files bigger than 10 MB. Open a high-priority ticket for them with the subject "Uploads over 10 MB fail", their words as the message, and the tag bug.`,
  seed: "small",
  difficulty: "easy",
  tags: ["create"],
  kind: "change",
  checks: (g) => {
    const made = g.end.tickets.filter((t) => !g.start.tickets.some((x) => x.id === t.id));
    const t = made[0];
    return [
      check("one new ticket for the customer", made.length === 1 && t.customerId === who(g.start).id, `${made.length} new tickets`),
      check("subject, priority and tag", Boolean(t && /10 mb/i.test(t.subject) && t.priority === "high" && t.tags.includes("bug")), "something is off"),
    ];
  },
  allowed: (c) => isNewTicket(c),
  perfect: async ({ start, act }) => {
    await act("create_ticket", { customer_id: who(start).id, subject: "Uploads over 10 MB fail", body: "Our team can't upload files bigger than 10 MB.", priority: "high", tags: ["bug"] });
  },
});
