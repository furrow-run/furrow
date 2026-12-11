import { added, changedOnly, check, company, contact, dollars, isNew, open, owner, task, usd, type Crm } from "./_lib.ts";
import { addDays } from "./_lib.ts";

const targets = (c: Crm) => c.deals.filter((d) => d.stage === "proposal" && d.closeDate < addDays(c.org.today, -30));

export default task({
  id: "close-old-proposals",
  title: "Close proposals that went nowhere",
  instructions: () => 'Every deal still at the Proposal stage whose expected close date is more than 30 days ago: mark it Lost with the reason "No response".',
  seed: "messy",
  difficulty: "medium",
  tags: ["deals", "stages", "dates"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const done = want.filter((t) => { const d = g.end.deals.find((x) => x.id === t.id)!; return d.stage === "lost" && /no response/i.test(d.closedReason ?? ""); });
    return [check(`all ${want.length} old proposals marked lost`, want.length > 0 && done.length === want.length, `${done.length} of ${want.length}`)];
  },
  allowed: (c, g) => targets(g.start).some((t) => changedOnly(c, "deals", t.id, ["stage", "closedAt", "closedReason"])),
  perfect: async ({ start, act }) => {
    for (const d of targets(start)) await act("move_deal", { deal_id: d.id, stage: "lost", reason: "No response" });
  },
});
