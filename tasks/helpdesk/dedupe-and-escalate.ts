import { after, agentIn, breached, changedOnly, check, customer, duplicates, isNewTicket, newMessages, numberIn, onAny, open, sameText, task, type Helpdesk } from "./_lib.ts";
import merge from "./merge-duplicates.ts";

const outages = (h: Helpdesk) => {
  const dupes = new Set(duplicates(h).map((d) => d.dupe.id));
  return open(h).filter((t) => t.tags.includes("outage") && !dupes.has(t.id));
};

export default task({
  id: "dedupe-and-escalate",
  title: "Clean up duplicates, then escalate outages",
  instructions: () => "First merge each newer duplicate ticket (same customer and subject, both open) into the older one. Then make every remaining open outage ticket urgent.",
  seed: "messy",
  difficulty: "hard",
  tags: ["cleanup", "priority", "multi-step"],
  kind: "change",
  checks: (g) => [...merge.checks(g), check("every open outage is urgent", outages(g.start).every((t) => after(g, t.id).priority === "urgent"), "some aren't")],
  allowed: (c, g) => merge.allowed(c, g) || onAny(c, outages(g.start).map((t) => t.id), ["priority", "dueAt", "messages"]),
  perfect: async ({ start, act }) => {
    await merge.perfect({ start, act });
    for (const t of outages(start)) if (t.priority !== "urgent") await act("set_priority", { ticket_id: t.id, priority: "urgent" });
  },
});
