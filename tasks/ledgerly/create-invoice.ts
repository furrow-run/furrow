import { check } from "../kit.ts";
import { active, addDays, isNew, newInvoices, sameLines, task, type Ledger } from "./_lib.ts";

const who = (l: Ledger) => active(l)[2];
const LINES = [
  { description: "Logo design", quantity: 2, unit_price: 750 },
  { description: "Brand guidelines", quantity: 1, unit_price: 1200 },
];

export default task({
  id: "create-invoice",
  title: "Make and send an invoice",
  instructions: (l) => `Invoice ${who(l).name} for 2 × Logo design at $750 each and 1 × Brand guidelines at $1,200. Use the normal tax and payment terms, and send it.`,
  seed: "small",
  difficulty: "easy",
  tags: ["invoices", "create"],
  kind: "change",
  checks: (g) => {
    const made = newInvoices(g);
    const inv = made.find((i) => i.customerId === who(g.start).id);
    return [
      check("one new invoice for the right customer", made.length === 1 && Boolean(inv), `${made.length} new invoice(s)`),
      check("the right lines", Boolean(inv && sameLines(inv, LINES)), "lines don't match"),
      check("normal tax (8.25%) and terms (due in 30 days)", Boolean(inv && inv.taxRate === 8.25 && inv.dueAt === addDays(g.start.company.today, 30)), "tax or due date is off"),
      check("sent, not a draft", inv?.status === "sent", "it's still a draft"),
    ];
  },
  allowed: (c, g) => isNew(c, "invoices") && c.after.customerId === who(g.start).id,
  perfect: async ({ start, act }) => {
    await act("create_invoice", { customer_id: who(start).id, lines: LINES });
  },
});
