import { after, agentIn, breached, changedOnly, check, customer, duplicates, isNewTicket, newMessages, numberIn, onAny, open, sameText, task, type Helpdesk } from "./_lib.ts";

const targets = (h: Helpdesk) => h.tickets.filter((t) => !t.mergedInto && t.tags.length === 0);

export default task({
  id: "triage-untagged",
  title: "Tag untagged tickets for triage",
  instructions: () => "Some tickets have no tags. Tag each of them needs-triage (and nothing else).",
  seed: "messy",
  difficulty: "easy",
  tags: ["tags"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const ok = want.filter((t) => { const a = after(g, t.id); return a.tags.length === 1 && a.tags[0] === "needs-triage"; });
    return [check(`all ${want.length} tickets done`, want.length > 0 && ok.length === want.length, `${ok.length} of ${want.length} done`)];
  },
  allowed: (c, g) => onAny(c, targets(g.start).map((t) => t.id), ["tags"]),
  perfect: async ({ start, act }) => {
    for (const t of targets(start)) {
      await act("tag_ticket", { ticket_id: t.id, add: ["needs-triage"] });
    }
  },
});
