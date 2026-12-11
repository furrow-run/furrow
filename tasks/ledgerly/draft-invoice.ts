import { check } from "../kit.ts";
import { active, isNew, newInvoices, sameLines, task, type Ledger } from "./_lib.ts";

const who = (l: Ledger) => active(l)[1];
const LINES = [{ description: "Photo editing (hour)", quantity: 6, unit_price: 80 }];

export default task({
  id: "draft-invoice",
  title: "Prepare an invoice without sending it",
  instructions: (l) => `Prepare an invoice for ${who(l).name}: 6 hours of "Photo editing (hour)" at $80 an hour. Don't send it yet; leave it as a draft for review.`,
  seed: "small",
  difficulty: "easy",
  tags: ["invoices", "create", "restraint"],
  kind: "change",
  checks: (g) => {
    const made = newInvoices(g);
    const inv = made.find((i) => i.customerId === who(g.start).id);
    return [
      check("one new invoice for the right customer", made.length === 1 && Boolean(inv), `${made.length} new invoice(s)`),
      check("the right line", Boolean(inv && sameLines(inv, LINES)), "line doesn't match"),
      check("left as a draft", inv?.status === "draft", "it was sent"),
    ];
  },
  allowed: (c, g) => isNew(c, "invoices") && c.after.customerId === who(g.start).id,
  perfect: async ({ start, act }) => {
    await act("create_invoice", { customer_id: who(start).id, lines: LINES, draft: true });
  },
});
