import { added, changedOnly, check, company, contact, dollars, isNew, open, owner, task, usd, type Crm } from "./_lib.ts";

const targets = (c: Crm) => c.deals.filter((d) => d.stage === "negotiation");

export default task({
  id: "schedule-reviews",
  title: "Book contract reviews",
  instructions: () => 'For every deal at the Negotiation stage, add a meeting on 2026-07-07 called "Contract review" (it hasn\'t happened yet, so not done).',
  seed: "small",
  difficulty: "medium",
  tags: ["activities", "filtering"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start).map((d) => d.id);
    const got = added(g, "activities").filter((a) => a.kind === "meeting" && /contract review/i.test(a.subject) && a.at === "2026-07-07" && !a.done);
    return [
      check(`a review on all ${want.length} negotiation deals`, want.every((id) => got.some((a) => a.dealId === id)), "some are missing or wrong"),
      check("no others", added(g, "activities").length === want.length, `${added(g, "activities").length} added`),
    ];
  },
  allowed: (c, g) => isNew(c, "activities") && targets(g.start).some((d) => d.id === c.after.dealId),
  perfect: async ({ start, act }) => {
    for (const d of targets(start)) await act("log_activity", { kind: "meeting", subject: "Contract review", deal_id: d.id, date: "2026-07-07", done: false });
  },
});
