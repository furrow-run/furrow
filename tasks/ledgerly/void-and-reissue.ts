import { check } from "../kit.ts";
import { active, changedOnly, isNew, linesIn, nameOf, newInvoices, sameLines, task, unpaid, type Ledger } from "./_lib.ts";

// The newest unpaid invoice with no payments, and the first other customer, who it should have gone to.
const target = (l: Ledger) => [...unpaid(l)].reverse().find((i) => !l.payments.some((p) => p.invoiceId === i.id))!;
const rightCustomer = (l: Ledger) => active(l).find((c) => c.id !== target(l).customerId)!;

export default task({
  id: "void-and-reissue",
  title: "Invoice made for the wrong customer",
  instructions: (l) =>
    `${target(l).number} was made for ${nameOf(l, target(l))} by mistake; it should have gone to ${rightCustomer(l).name}. Void it (reason: wrong customer) and send the same invoice to ${rightCustomer(l).name}: same items, same tax, same due date.`,
  seed: "small",
  difficulty: "hard",
  tags: ["invoices", "multi-step"],
  kind: "change",
  checks: (g) => {
    const t = target(g.start);
    const old = g.end.invoices.find((i) => i.id === t.id)!;
    const made = newInvoices(g);
    const inv = made.find((i) => i.customerId === rightCustomer(g.start).id);
    return [
      check(`${t.number} is void`, old.status === "void", "not void"),
      check("void reason says wrong customer", /wrong/i.test(old.voidReason ?? ""), `reason "${old.voidReason ?? ""}"`),
      check("new invoice for the right customer", made.length === 1 && Boolean(inv), `${made.length} new invoices`),
      check("same items, tax and due date", Boolean(inv && sameLines(inv, linesIn(t)) && inv.taxRate === t.taxRate && inv.dueAt === t.dueAt), "the new invoice differs"),
      check("the new invoice was sent", inv?.status === "sent", "not sent"),
    ];
  },
  allowed: (c, g) => changedOnly(c, "invoices", target(g.start).id, ["status", "voidedAt", "voidReason"]) || (isNew(c, "invoices") && c.after.customerId === rightCustomer(g.start).id),
  perfect: async ({ start, act }) => {
    const t = target(start);
    await act("void_invoice", { invoice_id: t.id, reason: "Wrong customer" });
    await act("create_invoice", { customer_id: rightCustomer(start).id, lines: linesIn(t), tax_rate: t.taxRate, due_at: t.dueAt });
  },
});
