import { check } from "../kit.ts";
import { added, isNew, newInvoices, sameLines, task } from "./_lib.ts";

const LINES = [{ description: "Social media kit", quantity: 1, unit_price: 450 }];

export default task({
  id: "new-customer-invoice",
  title: "New client: add them and invoice them",
  instructions: () => "A new client, Lumen Labs (billing email hello@lumenlabs.example), ordered one Social media kit for $450. Add them as a customer and send them the invoice with the normal tax and terms.",
  seed: "small",
  difficulty: "medium",
  tags: ["customers", "invoices", "create"],
  kind: "change",
  checks: (g) => {
    const cust = added(g, "customers").find((c) => /lumen labs/i.test(c.name));
    const inv = newInvoices(g).find((i) => i.customerId === cust?.id);
    return [
      check("Lumen Labs added with the right email", Boolean(cust && cust.email === "hello@lumenlabs.example"), "customer missing or email wrong"),
      check("only one customer added", added(g, "customers").length === 1, "more than one customer added"),
      check("invoice with one Social media kit at $450", Boolean(inv && sameLines(inv, LINES) && inv.taxRate === 8.25), "invoice missing or wrong"),
      check("the invoice was sent", inv?.status === "sent", "not sent"),
    ];
  },
  allowed: (c, g) => isNew(c, "customers") || (isNew(c, "invoices") && added(g, "customers").some((x) => x.id === c.after.customerId)),
  perfect: async ({ act }) => {
    const res = (await act("create_customer", { name: "Lumen Labs", email: "hello@lumenlabs.example" })) as { result: { id: string } };
    await act("create_invoice", { customer_id: res.result.id, lines: LINES });
  },
});
