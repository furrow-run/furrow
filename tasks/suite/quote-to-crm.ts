import { added, check, crmContact, fieldsOnly, hdCustomer, ledgerCustomer, m, newOf, numberIn, sameText, sentMail, task, usd, type G, type Suite } from "./_lib.ts";

const email = (s: Suite) => s.inbox.messages.find((x) => x.subject.startsWith("Quote for 20 pallets"))!;
const contact = (s: Suite) => crmContact(s, email(s).from);

export default task({
  id: "quote-to-crm",
  title: "Turn a quote request into a deal",
  instructions: () => 'A customer emailed asking for a quote for 20 pallets of copy paper. Our price is $215 a pallet. In the CRM, make a deal for their company called "<company>: 20 pallets of copy paper" for the total, at the Proposal stage, with them as the contact. Then reply to the email with the total.',
  worlds: ["crm", "inbox"],
  difficulty: "hard",
  tags: ["across apps", "deals", "replies"],
  kind: "change",
  checks: (g) => {
    const ct = contact(g.start);
    const d = newOf(g.start.crm.deals, g.end.crm.deals)[0];
    const r = newOf(g.start.inbox.messages, g.end.inbox.messages).find((x) => x.threadId === email(g.start).threadId);
    return [
      check("a deal for the right company and contact", Boolean(d && d.companyId === ct.companyId && d.contactId === ct.id && /20 pallets/i.test(d.name)), "no deal, or wrong company/contact"),
      check("$4,300 at the proposal stage", Boolean(d && d.amount === 430_000 && d.stage === "proposal"), "amount or stage is off"),
      check("the customer got the total", Boolean(r && /4,?300/.test(r.body)), "no reply with the total"),
    ];
  },
  allowed: (c) => added(c, "crm", "deals") || sentMail(c),
  perfect: async ({ start, act }) => {
    const ct = contact(start);
    const co = start.crm.companies.find((x) => x.id === ct.companyId)!;
    await act("crm_create_deal", { name: `${co.name}: 20 pallets of copy paper`, company_id: co.id, contact_id: ct.id, stage: "proposal", amount: 4300 });
    await act("inbox_reply", { message_id: email(start).id, body: "Thanks! 20 pallets come to $4,300.00 delivered." });
  },
});
