import { added, changedOnly, check, company, contact, dollars, isNew, open, owner, task, usd, type Crm } from "./_lib.ts";

const target = (c: Crm) => open(c)[2];

export default task({
  id: "log-call",
  title: "Log a call",
  instructions: (c) => `You just called ${contact(c, target(c).contactId!).name} about "${target(c).name}". Log the call on that deal with the subject "Pricing questions".`,
  seed: "small",
  difficulty: "easy",
  tags: ["activities"],
  kind: "change",
  checks: (g) => {
    const a = added(g, "activities");
    return [
      check("a call logged on the deal", a.some((x) => x.dealId === target(g.start).id && x.kind === "call" && x.done && /pricing/i.test(x.subject)), "no matching call"),
      check("only one activity", a.length === 1, `${a.length} logged`),
    ];
  },
  allowed: (c, g) => isNew(c, "activities") && c.after.dealId === target(g.start).id,
  perfect: async ({ start, act }) => {
    await act("log_activity", { kind: "call", subject: "Pricing questions", deal_id: target(start).id });
  },
});
