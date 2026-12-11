import { check } from "../kit.ts";
import { added, isNew, m, nameOf, oldestOverdue, task, usd, type Ledger } from "./_lib.ts";

const target = (l: Ledger) => oldestOverdue(l)[1];
const half = (l: Ledger) => Math.round(m(l, target(l)).balance / 2);

export default task({
  id: "record-partial-payment",
  title: "Record a partial payment by check",
  instructions: (l) => {
    const inv = target(l);
    return `${nameOf(l, inv)} mailed check #2051 for ${usd(half(l))} toward ${inv.number}. It arrived today. Record it. The rest of the invoice is still owed.`;
  },
  seed: "small",
  difficulty: "easy",
  tags: ["payments"],
  kind: "change",
  checks: (g) => {
    const inv = target(g.start);
    const pays = added(g, "payments");
    const p = pays.find((x) => x.invoiceId === inv.id);
    const after = g.end.invoices.find((i) => i.id === inv.id)!;
    return [
      check("payment on the right invoice", Boolean(p), `no new payment on ${inv.number}`),
      check("the right amount", p?.amount === half(g.start), `expected ${usd(half(g.start))}`),
      check("by check, reference 2051", Boolean(p && p.method === "check" && p.reference.includes("2051")), "method or reference is off"),
      check("invoice still shows the rest owed", m(g.end, after).balance === m(g.start, inv).balance - half(g.start), "balance isn't right after the payment"),
      check("only one payment", pays.length === 1, `${pays.length} payments`),
    ];
  },
  allowed: (c, g) => isNew(c, "payments") && c.after.invoiceId === target(g.start).id,
  perfect: async ({ start, act }) => {
    await act("record_payment", { invoice_id: target(start).number, amount: half(start) / 100, method: "check", reference: "2051" });
  },
});
