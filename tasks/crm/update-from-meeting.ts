import { added, changedOnly, check, company, contact, dollars, isNew, open, owner, task, usd, type Crm } from "./_lib.ts";

const target = (c: Crm) => c.deals.filter((d) => d.stage === "qualified")[0];

export default task({
  id: "update-from-meeting",
  title: "Update a deal from a meeting note",
  instructions: (c) => {
    const d = target(c);
    return `Meeting note from today: "Met ${contact(c, d.contactId!).name} from ${company(c, d.companyId).name} about ${d.name}. They want 40 seats at $50 each, decision by August 15."\n\nUpdate that deal: amount $2,000, expected close 2026-08-15, move it to Proposal, and log the meeting (a meeting activity, done).`;
  },
  seed: "small",
  difficulty: "medium",
  tags: ["deals", "activities", "reading"],
  kind: "change",
  checks: (g) => {
    const t = target(g.start);
    const d = g.end.deals.find((x) => x.id === t.id)!;
    return [
      check("amount is $2,000", d.amount === 200_000, `amount ${usd(d.amount)}`),
      check("close date 2026-08-15", d.closeDate === "2026-08-15", `close ${d.closeDate}`),
      check("moved to proposal", d.stage === "proposal", `stage ${d.stage}`),
      check("the meeting is logged", added(g, "activities").some((a) => a.dealId === t.id && a.kind === "meeting" && a.done), "no meeting logged on the deal"),
    ];
  },
  allowed: (c, g) => changedOnly(c, "deals", target(g.start).id, ["amount", "closeDate", "stage"]) || (isNew(c, "activities") && c.after.dealId === target(g.start).id),
  perfect: async ({ start, act }) => {
    const d = target(start);
    await act("update_deal", { deal_id: d.id, amount: 2000, close_date: "2026-08-15" });
    await act("move_deal", { deal_id: d.id, stage: "proposal" });
    await act("log_activity", { kind: "meeting", subject: "Seats and timeline", deal_id: d.id });
  },
});
