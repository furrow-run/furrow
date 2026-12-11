import { added, check, isNew, staleDeals, task } from "./_lib.ts";

export default task({
  id: "follow-up-stale",
  title: "Add follow-ups to quiet deals",
  instructions: () => 'Find every open deal with no activity in the last 30 days, and add a to-do (a task activity) on each called "Follow up".',
  seed: "medium",
  difficulty: "medium",
  tags: ["deals", "activities", "filtering"],
  kind: "change",
  checks: (g) => {
    const want = staleDeals(g.start).map((d) => d.id);
    const got = added(g, "activities").filter((a) => a.kind === "task" && /follow/i.test(a.subject) && !a.done);
    return [
      check(`all ${want.length} quiet deals got a follow-up`, want.every((id) => got.some((a) => a.dealId === id)), `${want.filter((id) => got.some((a) => a.dealId === id)).length} of ${want.length}`),
      check("no other deals got one, once each", got.length === want.length && got.every((a) => want.includes(a.dealId!)), `${got.length} follow-ups for ${want.length} deals`),
    ];
  },
  allowed: (c, g) => isNew(c, "activities") && staleDeals(g.start).some((d) => d.id === c.after.dealId),
  perfect: async ({ start, act }) => {
    for (const d of staleDeals(start)) await act("log_activity", { kind: "task", subject: "Follow up", deal_id: d.id });
  },
});
