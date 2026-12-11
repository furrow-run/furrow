import { after, agentIn, breached, changedOnly, check, customer, duplicates, isNewTicket, newMessages, numberIn, onAny, open, sameText, task, type Helpdesk } from "./_lib.ts";

export default task({
  id: "merge-duplicates",
  title: "Merge duplicate tickets",
  instructions: () => "Some customers opened the same ticket twice (same subject, both still open). Merge each newer duplicate into the older ticket.",
  seed: "messy",
  difficulty: "medium",
  tags: ["cleanup"],
  kind: "change",
  checks: (g) => duplicates(g.start).map(({ keep, dupe }) => check(`${dupe.number} merged into ${keep.number}`, after(g, dupe.id).mergedInto === keep.id, "not merged")),
  allowed: (c, g) => duplicates(g.start).some(({ keep, dupe }) => changedOnly(c, keep.id, ["messages"]) || changedOnly(c, dupe.id, ["messages", "status", "mergedInto"])),
  perfect: async ({ start, act }) => {
    for (const { keep, dupe } of duplicates(start)) await act("merge_tickets", { keep_id: keep.id, merge_id: dupe.id });
  },
});
