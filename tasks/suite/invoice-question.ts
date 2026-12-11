import { added, check, crmContact, fieldsOnly, hdCustomer, ledgerCustomer, m, newOf, numberIn, sameText, sentMail, task, usd, type G, type Suite } from "./_lib.ts";

const email = (s: Suite) => s.inbox.messages.find((x) => x.subject.startsWith("Question about INV-"))!;
const invoice = (s: Suite) => s.ledgerly.invoices.find((i) => i.number === email(s).subject.replace("Question about ", ""))!;

export default task({
  id: "invoice-question",
  title: "Answer an invoice question from the books",
  instructions: (s) => `${email(s).from} emailed about ${invoice(s).number}. Look it up in Ledgerly and reply to the email with its total and its due date.`,
  worlds: ["ledgerly", "inbox"],
  difficulty: "medium",
  tags: ["across apps", "replies", "lookup"],
  kind: "change",
  checks: (g) => {
    const inv = invoice(g.start);
    const r = newOf(g.start.inbox.messages, g.end.inbox.messages).find((x) => x.threadId === email(g.start).threadId);
    const total = usd(m(g.start.ledgerly, inv).total);
    return [check(`reply has ${total} and ${inv.dueAt}`, Boolean(r && r.body.includes(total.replace("$", "")) && r.body.includes(inv.dueAt)), "no reply, or the total or due date is missing")];
  },
  allowed: (c) => sentMail(c),
  perfect: async ({ start, act }) => {
    const inv = invoice(start);
    await act("inbox_reply", { message_id: email(start).id, body: `Hi! ${inv.number} totals ${usd(m(start.ledgerly, inv).total)} and is due ${inv.dueAt}.` });
  },
});
