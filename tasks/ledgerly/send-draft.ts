import { check } from "../kit.ts";
import { changedOnly, task, type Ledger } from "./_lib.ts";

const draft = (l: Ledger) => l.invoices.find((i) => i.status === "draft")!;

export default task({
  id: "send-draft",
  title: "Send the forgotten draft",
  instructions: () => "There's an invoice that was saved as a draft and never sent. Find it and send it.",
  seed: "small",
  setup: [{ action: "create_invoice", input: { customer_id: "cus_003", lines: [{ description: "Print layout", quantity: 1, unit_price: 300 }], draft: true } }],
  difficulty: "easy",
  tags: ["invoices"],
  kind: "change",
  checks: (g) => {
    const d = draft(g.start);
    return [check(`${d.number} was sent`, g.end.invoices.find((i) => i.id === d.id)?.status === "sent", "still a draft")];
  },
  allowed: (c, g) => changedOnly(c, "invoices", draft(g.start).id, ["status", "issuedAt"]),
  perfect: async ({ start, act }) => {
    await act("send_invoice", { invoice_id: draft(start).id });
  },
});
