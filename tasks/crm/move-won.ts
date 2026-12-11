import { added, changedOnly, check, company, contact, dollars, isNew, open, owner, task, usd, type Crm } from "./_lib.ts";

// The three negotiation deals with the earliest ids.
const targets = (c: Crm) => c.deals.filter((d) => d.stage === "negotiation").slice(0, 3);

export default task({
  id: "move-won",
  title: "Close the deals that signed",
  instructions: (c) => `These deals signed their contracts today:\n\n${targets(c).map((d) => `  ${d.name}`).join("\n")}\n\nMove each one to Won, with the reason "Signed contract".`,
  seed: "medium",
  difficulty: "easy",
  tags: ["deals", "stages"],
  kind: "change",
  checks: (g) => targets(g.start).map((t) => {
    const d = g.end.deals.find((x) => x.id === t.id)!;
    return check(`${t.name} is won`, d.stage === "won" && /signed/i.test(d.closedReason ?? ""), `stage ${d.stage}, reason "${d.closedReason ?? ""}"`);
  }),
  allowed: (c, g) => targets(g.start).some((t) => changedOnly(c, "deals", t.id, ["stage", "closedAt", "closedReason"])),
  perfect: async ({ start, act }) => {
    for (const d of targets(start)) await act("move_deal", { deal_id: d.id, stage: "won", reason: "Signed contract" });
  },
});
