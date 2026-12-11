import { check } from "../kit.ts";
import { changedOnly, dollars, linesIn, task, unpaid, usd, type Ledger } from "./_lib.ts";

// The first unpaid invoice (by number) with no payments; its first line was billed $20 too high.
const target = (l: Ledger) => [...unpaid(l)].sort((a, b) => (a.number < b.number ? -1 : 1)).find((i) => !l.payments.some((p) => p.invoiceId === i.id))!;
const right = (l: Ledger) => target(l).lines[0].unitPrice - 2000;

export default task({
  id: "fix-line-price",
  title: "Correct a wrong price on an invoice",
  instructions: (l) => {
    const t = target(l);
    return `${t.number} was billed at the wrong price. Its first line ("${t.lines[0].description}") should be ${usd(right(l))} each, not ${usd(t.lines[0].unitPrice)}. Fix that price. Everything else on the invoice stays the same.`;
  },
  seed: "medium",
  difficulty: "medium",
  tags: ["invoices", "edit"],
  kind: "change",
  checks: (g) => {
    const t = target(g.start);
    const after = g.end.invoices.find((i) => i.id === t.id)!;
    const want = t.lines.map((x, i) => (i === 0 ? { ...x, unitPrice: right(g.start) } : x));
    return [
      check("first line's price fixed", after.lines[0]?.unitPrice === right(g.start), `it's ${dollars(after.lines[0]?.unitPrice ?? 0)}`),
      check("other lines and quantities unchanged", JSON.stringify(after.lines) === JSON.stringify(want), "lines were changed in other ways"),
    ];
  },
  allowed: (c, g) => changedOnly(c, "invoices", target(g.start).id, ["lines"]),
  perfect: async ({ start, act }) => {
    const lines = linesIn(target(start));
    lines[0].unit_price = right(start) / 100;
    await act("update_invoice", { invoice_id: target(start).id, lines });
  },
});
