import { check } from "../kit.ts";
import { added, isNew, m, nameOf, task, unpaid, usd, type Ledger } from "./_lib.ts";

// Three unpaid invoices of three different customers, each the only one of theirs with that amount owed.
function deposits(l: Ledger) {
  const seen = new Set<string>();
  const out: { inv: Ledger["invoices"][number]; ref: string }[] = [];
  for (const inv of [...unpaid(l)].sort((a, b) => (a.number < b.number ? -1 : 1))) {
    if (seen.has(inv.customerId) || l.payments.some((p) => p.invoiceId === inv.id)) continue;
    if (unpaid(l).some((o) => o.id !== inv.id && o.customerId === inv.customerId && m(l, o).balance === m(l, inv).balance)) continue;
    seen.add(inv.customerId);
    out.push({ inv, ref: `DEP-${70 + out.length}` });
    if (out.length === 3) break;
  }
  return out;
}

export default task({
  id: "record-payments-batch",
  title: "Record three bank deposits",
  instructions: (l) =>
    `Today's bank deposits (all received 2026-06-30, by bank transfer):\n\n${deposits(l)
      .map((d) => `  ${d.ref}  ${nameOf(l, d.inv)}  ${usd(m(l, d.inv).balance)}`)
      .join("\n")}\n\nEach one pays one invoice in full. Find the right invoice for each (same customer, same amount owed) and record the payment with the deposit reference.`,
  seed: "medium",
  difficulty: "hard",
  tags: ["payments", "matching"],
  kind: "change",
  checks: (g) => {
    const pays = added(g, "payments");
    const ds = deposits(g.start);
    return [
      ...ds.map((d) => {
        const p = pays.find((x) => x.invoiceId === d.inv.id);
        return check(
          `${d.ref} recorded on ${d.inv.number}`,
          Boolean(p && p.amount === m(g.start, d.inv).balance && p.reference.includes(d.ref) && p.method === "bank"),
          "missing, wrong amount, wrong method or wrong reference",
        );
      }),
      check("no other payments", pays.length === ds.length, `${pays.length} payments for ${ds.length} deposits`),
    ];
  },
  allowed: (c, g) => isNew(c, "payments") && deposits(g.start).some((d) => d.inv.id === c.after.invoiceId),
  perfect: async ({ start, act }) => {
    for (const d of deposits(start)) {
      await act("record_payment", { invoice_id: d.inv.id, amount: m(start, d.inv).balance / 100, method: "bank", reference: d.ref, paid_at: "2026-06-30" });
    }
  },
});
