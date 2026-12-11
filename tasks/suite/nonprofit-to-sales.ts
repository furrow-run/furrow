import { added, check, crmContact, fieldsOnly, hdCustomer, ledgerCustomer, m, newOf, numberIn, sameText, sentMail, task, usd, type G, type Suite } from "./_lib.ts";

const targets = (s: Suite) => s.helpdesk.tickets.filter((t) => /nonprofit/i.test(t.subject) && ["new", "open", "pending"].includes(t.status));
const contactOf = (s: Suite, customerId: string) => crmContact(s, s.helpdesk.customers.find((c) => c.id === customerId)!.email);

export default task({
  id: "nonprofit-to-sales",
  title: "Pass discount questions to sales",
  instructions: () => 'For every open ticket asking about a nonprofit discount: log an email activity on that customer\'s contact in the CRM with the subject "Asked about nonprofit discount", and reply on the ticket "Our sales team will reach out today." (leave it pending).',
  worlds: ["helpdesk", "crm"],
  difficulty: "medium",
  tags: ["across apps", "activities", "replies"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const acts = newOf(g.start.crm.activities, g.end.crm.activities);
    return [
      check(`a CRM activity for all ${want.length}`, want.length > 0 && want.every((t) => acts.some((a) => a.contactId === contactOf(g.start, t.customerId).id && /nonprofit/i.test(a.subject))), "missing"),
      check("each ticket answered and pending", want.every((t) => { const x = g.end.helpdesk.tickets.find((y) => y.id === t.id)!; return x.status === "pending" && x.messages.some((mm) => /sales team/i.test(mm.body)); }), "not all answered"),
    ];
  },
  allowed: (c, g) => added(c, "crm", "activities") || targets(g.start).some((t) => fieldsOnly(c, "helpdesk", "tickets", t.id, ["messages", "status"])),
  perfect: async ({ start, act }) => {
    for (const t of targets(start)) {
      await act("crm_log_activity", { kind: "email", subject: "Asked about nonprofit discount", contact_id: contactOf(start, t.customerId).id });
      await act("helpdesk_reply_ticket", { ticket_id: t.id, body: "Our sales team will reach out today.", status: "pending" });
    }
  },
});
