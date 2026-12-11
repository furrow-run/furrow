import { added, changedOnly, check, company, contact, dollars, isNew, open, owner, task, usd, type Crm } from "./_lib.ts";

const targets = (c: Crm) => c.activities.filter((a) => a.kind === "task" && !a.done && a.at < c.org.today);

export default task({
  id: "complete-overdue-todos",
  title: "Tick off finished to-dos",
  instructions: () => "All the to-dos (task activities) dated before today were actually done last week. Mark each of them done.",
  seed: "medium",
  difficulty: "easy",
  tags: ["activities"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const done = want.filter((t) => g.end.activities.find((a) => a.id === t.id)?.done);
    return [check(`all ${want.length} past to-dos marked done`, want.length > 0 && done.length === want.length, `${done.length} of ${want.length}`)];
  },
  allowed: (c, g) => targets(g.start).some((t) => changedOnly(c, "activities", t.id, ["done"])),
  perfect: async ({ start, act }) => {
    for (const t of targets(start)) await act("complete_activity", { activity_id: t.id });
  },
});
