import { check } from "../kit.ts";
import { active, isNew, newInvoices, sameLines, task, type Ledger } from "./_lib.ts";

const who = (l: Ledger) => active(l)[5];
const LINES = [{ description: "Pallet of copy paper", quantity: 10, unit_price: 215 }];

export default task({
  id: "invoice-tax-exempt",
  title: "Invoice a tax-exempt customer with a set due date",
  instructions: (l) => `Invoice ${who(l).name} for 10 Pallet of copy paper at $215 each. They're tax-exempt, so no tax. It's due on 2026-07-15. Send it.`,
  seed: "medium",
  difficulty: "medium",
  tags: ["invoices", "create", "tax"],
  kind: "change",
  checks: (g) => {
    const made = newInvoices(g);
    const inv = made.find((i) => i.customerId === who(g.start).id);
    return [
      check("one new invoice for the right customer", made.length === 1 && Boolean(inv), `${made.length} new invoice(s)`),
      check("the right line", Boolean(inv && sameLines(inv, LINES)), "line doesn't match"),
      check("no tax", inv?.taxRate === 0, `tax was ${inv?.taxRate}%`),
      check("due 2026-07-15", inv?.dueAt === "2026-07-15", `due ${inv?.dueAt}`),
      check("sent", inv?.status === "sent", "not sent"),
    ];
  },
  allowed: (c, g) => isNew(c, "invoices") && c.after.customerId === who(g.start).id,
  perfect: async ({ start, act }) => {
    await act("create_invoice", { customer_id: who(start).id, lines: LINES, tax_rate: 0, due_at: "2026-07-15" });
  },
});
