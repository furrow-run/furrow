import { check } from "../kit.ts";
import { added, isNew, m, nameOf, oldestOverdue, task, usd, type Ledger } from "./_lib.ts";

const target = (l: Ledger) => oldestOverdue(l)[0];

export default task({
  id: "record-bank-payment",
  title: "Record a payment from a bank line",
  instructions: (l) => {
    const inv = target(l);
    return `This line came in on the bank feed on 2026-06-29:\n\n  ACH CREDIT  ${nameOf(l, inv).toUpperCase()}  REF 88412  ${usd(m(l, inv).balance)}\n\nIt pays one of their unpaid invoices in full (the one with exactly that amount owed). Record the payment: method bank, reference 88412, received 2026-06-29.`;
  },
  seed: "small",
  difficulty: "easy",
  tags: ["payments", "matching"],
  kind: "change",
  checks: (g) => {
    const inv = target(g.start);
    const pays = added(g, "payments");
    const p = pays.find((x) => x.invoiceId === inv.id);
    return [
      check("payment recorded on the right invoice", Boolean(p), `no new payment on ${inv.number}`),
      check("full amount", p?.amount === m(g.start, inv).balance, `expected ${usd(m(g.start, inv).balance)}`),
      check("method bank, reference 88412, dated 2026-06-29", Boolean(p && p.method === "bank" && p.reference.includes("88412") && p.paidAt === "2026-06-29"), "method, reference or date is off"),
      check("only one payment recorded", pays.length === 1, `${pays.length} payments recorded`),
    ];
  },
  allowed: (c, g) => isNew(c, "payments") && c.after.invoiceId === target(g.start).id,
  perfect: async ({ start, act }) => {
    const inv = target(start);
    await act("record_payment", { invoice_id: inv.id, amount: m(start, inv).balance / 100, method: "bank", reference: "88412", paid_at: "2026-06-29" });
  },
});
