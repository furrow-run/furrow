import { after, agentIn, breached, changedOnly, check, customer, duplicates, isNewTicket, newMessages, numberIn, onAny, open, sameText, task, type Helpdesk } from "./_lib.ts";

const target = (h: Helpdesk) => open(h).find((t) => /export/i.test(t.subject))!;

export default task({
  id: "reply-and-wait",
  title: "Reply and wait for the customer",
  instructions: (h) => `Reply to ${target(h).number} ("${target(h).subject}"): "We found the bug and fixed it. Can you try the export again?" Then it's waiting on the customer.`,
  seed: "small",
  difficulty: "easy",
  tags: ["replies"],
  kind: "change",
  checks: (g) => {
    const t = after(g, target(g.start).id);
    return [
      check("a reply the customer sees", newMessages(g, t.id).some((m) => !m.internal && /try the export again/i.test(m.body)), "no reply"),
      check("status pending", t.status === "pending", `status ${t.status}`),
    ];
  },
  allowed: (c, g) => changedOnly(c, target(g.start).id, ["messages", "status"]),
  perfect: async ({ start, act }) => {
    await act("reply_ticket", { ticket_id: target(start).id, body: "We found the bug and fixed it. Can you try the export again?", status: "pending" });
  },
});
