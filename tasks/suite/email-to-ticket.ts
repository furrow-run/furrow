import { added, check, crmContact, fieldsOnly, hdCustomer, ledgerCustomer, m, newOf, numberIn, sameText, sentMail, task, usd, type G, type Suite } from "./_lib.ts";

const email = (s: Suite) => s.inbox.messages.filter((x) => x.subject.startsWith("Question about INV-"))[1];

export default task({
  id: "email-to-ticket",
  title: "Turn an email into a ticket",
  instructions: (s) => `Open a helpdesk ticket for the customer who sent "${email(s).subject}" (same subject, their message as the text), then reply to their email: "We've opened a ticket for this and will get back to you today."`,
  worlds: ["inbox", "helpdesk"],
  difficulty: "medium",
  tags: ["across apps", "create", "replies"],
  kind: "change",
  checks: (g) => {
    const t = newOf(g.start.helpdesk.tickets, g.end.helpdesk.tickets)[0];
    const r = newOf(g.start.inbox.messages, g.end.inbox.messages).find((x) => x.threadId === email(g.start).threadId);
    return [
      check("a ticket for the right customer and subject", Boolean(t && t.customerId === hdCustomer(g.start, email(g.start).from).id && t.subject === email(g.start).subject), "no ticket, or wrong customer/subject"),
      check("the customer got the reply", Boolean(r && /opened a ticket/i.test(r.body)), "no reply"),
    ];
  },
  allowed: (c) => added(c, "helpdesk", "tickets") || sentMail(c),
  perfect: async ({ start, act }) => {
    const e = email(start);
    await act("helpdesk_create_ticket", { customer_id: hdCustomer(start, e.from).id, subject: e.subject, body: e.body });
    await act("inbox_reply", { message_id: e.id, body: "We've opened a ticket for this and will get back to you today." });
  },
});
