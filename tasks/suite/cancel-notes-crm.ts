import { added, check, crmContact, fieldsOnly, hdCustomer, ledgerCustomer, m, newOf, numberIn, sameText, sentMail, task, usd, type G, type Suite } from "./_lib.ts";

const targets = (s: Suite) => s.helpdesk.tickets.filter((t) => t.tags.includes("cancel") && ["new", "open", "pending"].includes(t.status));
const companyOf = (s: Suite, customerId: string) => crmContact(s, s.helpdesk.customers.find((c) => c.id === customerId)!.email).companyId!;

export default task({
  id: "cancel-notes-crm",
  title: "Tell sales about cancellations",
  instructions: () => 'For every open cancellation ticket in the helpdesk: add a note "Asked to cancel" on that customer\'s company in the CRM, then answer the ticket with the Cancellation confirmed macro.',
  worlds: ["helpdesk", "crm"],
  difficulty: "medium",
  tags: ["across apps", "notes", "macros"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const notes = newOf(g.start.crm.notes, g.end.crm.notes);
    return [
      check(`a CRM note for all ${want.length}`, want.length > 0 && want.every((t) => notes.some((n) => n.on === "company" && n.targetId === companyOf(g.start, t.customerId) && /cancel/i.test(n.text))), "notes missing"),
      check("every ticket got the macro", want.every((t) => g.end.helpdesk.tickets.find((x) => x.id === t.id)!.status === "solved"), "some weren't answered"),
    ];
  },
  allowed: (c, g) => added(c, "crm", "notes") || targets(g.start).some((t) => fieldsOnly(c, "helpdesk", "tickets", t.id, ["messages", "status", "tags"])),
  perfect: async ({ start, act }) => {
    for (const t of targets(start)) {
      await act("crm_add_note", { on: "company", target_id: companyOf(start, t.customerId), text: "Asked to cancel" });
      await act("helpdesk_apply_macro", { ticket_id: t.id, macro_id: "mc_cancel" });
    }
  },
});
