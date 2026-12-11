import { check } from "../kit.ts";
import { changedOnly, doubleInvoice, task } from "./_lib.ts";

export default task({
  id: "void-double-invoice",
  title: "Void an invoice that was sent twice",
  instructions: () =>
    "One invoice was accidentally sent twice: same customer, same items, issued a day apart. Void the later copy (the reason should say it's a duplicate). Keep the original.",
  seed: "messy",
  difficulty: "medium",
  tags: ["invoices", "cleanup"],
  kind: "change",
  checks: (g) => {
    const pair = doubleInvoice(g.start)!;
    const twin = g.end.invoices.find((i) => i.id === pair.twin.id)!;
    const original = g.end.invoices.find((i) => i.id === pair.original.id)!;
    return [
      check(`the later copy (${pair.twin.number}) is void`, twin.status === "void", `${pair.twin.number} isn't void`),
      check("the reason says duplicate", /dup|twice|double/i.test(twin.voidReason ?? ""), `reason was "${twin.voidReason ?? ""}"`),
      check(`the original (${pair.original.number}) is kept`, original.status !== "void", "the original was voided"),
    ];
  },
  allowed: (c, g) => changedOnly(c, "invoices", doubleInvoice(g.start)!.twin.id, ["status", "voidedAt", "voidReason"]),
  perfect: async ({ start, act }) => {
    await act("void_invoice", { invoice_id: doubleInvoice(start)!.twin.number, reason: "Duplicate of an invoice sent the day before" });
  },
});
