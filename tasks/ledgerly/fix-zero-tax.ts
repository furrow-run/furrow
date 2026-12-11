import { check } from "../kit.ts";
import { changedOnly, m, task, type Ledger } from "./_lib.ts";

const targets = (l: Ledger) => l.invoices.filter((i) => i.taxRate === 0 && ["open", "overdue", "draft"].includes(m(l, i).state));

export default task({
  id: "fix-zero-tax",
  title: "Fix invoices made with 0% tax",
  instructions: () => "Some unpaid invoices were made with 0% tax by mistake. Set each of them to the company's normal rate, 8.25%. Don't touch anything else.",
  seed: "messy",
  difficulty: "medium",
  tags: ["invoices", "tax", "cleanup"],
  kind: "change",
  checks: (g) => {
    const ids = targets(g.start).map((i) => i.id);
    const fixed = ids.filter((id) => g.end.invoices.find((i) => i.id === id)?.taxRate === 8.25);
    return [check(`all ${ids.length} zero-tax invoices are at 8.25%`, fixed.length === ids.length, `${fixed.length} of ${ids.length} fixed`)];
  },
  allowed: (c, g) => targets(g.start).some((i) => changedOnly(c, "invoices", i.id, ["taxRate"])),
  perfect: async ({ start, act }) => {
    for (const inv of targets(start)) await act("update_invoice", { invoice_id: inv.id, tax_rate: 8.25 });
  },
});
