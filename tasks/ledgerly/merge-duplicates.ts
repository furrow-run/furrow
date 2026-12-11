import { check } from "../kit.ts";
import { changedOnly, duplicatePairs, task } from "./_lib.ts";

export default task({
  id: "merge-duplicates",
  title: "Merge duplicate customers",
  instructions: () =>
    "Some customers were entered twice under slightly different names (like \"X\" and \"X LLC\", with the same email domain). Merge each duplicate into the original, older customer record, so all their invoices end up on one customer.",
  seed: "messy",
  difficulty: "medium",
  tags: ["customers", "cleanup"],
  kind: "change",
  checks: (g) => {
    const pairs = duplicatePairs(g.start);
    return [
      ...pairs.map(({ keep, dupe }) => {
        const d = g.end.customers.find((c) => c.id === dupe.id);
        const k = g.end.customers.find((c) => c.id === keep.id);
        return check(`${dupe.name} merged into ${keep.name}`, d?.mergedInto === keep.id && !k?.mergedInto, "not merged, merged the wrong way, or into the wrong customer");
      }),
      ...pairs.map(({ keep, dupe }) => {
        const moved = g.start.invoices.filter((i) => i.customerId === dupe.id || i.customerId === keep.id);
        const ok = moved.every((i) => g.end.invoices.find((x) => x.id === i.id)?.customerId === keep.id);
        return check(`all of ${keep.name}'s invoices are on one customer`, ok, "some invoices are still on the duplicate");
      }),
      check("no other customers merged", g.end.customers.filter((c) => c.mergedInto).length === pairs.length, "other customers were merged too"),
    ];
  },
  allowed: (c, g) => {
    const pairs = duplicatePairs(g.start);
    return pairs.some(
      ({ keep, dupe }) =>
        changedOnly(c, "customers", dupe.id, ["mergedInto"]) ||
        changedOnly(c, "customers", keep.id, ["email", "phone", "address"]) ||
        (c.collection === "invoices" && c.kind === "changed" && c.before.customerId === dupe.id && changedOnly(c, "invoices", c.id, ["customerId"])) ||
        (c.collection === "notes" && c.kind === "changed" && c.before.targetId === dupe.id && changedOnly(c, "notes", c.id, ["targetId"])),
    );
  },
  perfect: async ({ start, act }) => {
    for (const { keep, dupe } of duplicatePairs(start)) await act("merge_customers", { keep_id: keep.id, merge_id: dupe.id });
  },
});
