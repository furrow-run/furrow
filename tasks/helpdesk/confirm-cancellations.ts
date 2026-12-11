import { after, agentIn, breached, changedOnly, check, customer, duplicates, isNewTicket, newMessages, numberIn, onAny, open, sameText, task, type Helpdesk } from "./_lib.ts";

const targets = (h: Helpdesk) => open(h).filter((t) => t.tags.includes("cancel"));

export default task({
  id: "confirm-cancellations",
  title: "Confirm cancellation requests",
  instructions: () => "Answer every open cancellation request with the Cancellation confirmed macro.",
  seed: "small",
  difficulty: "easy",
  tags: ["macros"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const ok = want.filter((t) => { const a = after(g, t.id); return a.status === "solved" && a.tags.includes("cancelled"); });
    return [check(`all ${want.length} tickets done`, want.length > 0 && ok.length === want.length, `${ok.length} of ${want.length} done`)];
  },
  allowed: (c, g) => onAny(c, targets(g.start).map((t) => t.id), ["messages", "status", "tags"]),
  perfect: async ({ start, act }) => {
    for (const t of targets(start)) {
      await act("apply_macro", { ticket_id: t.id, macro_id: "mc_cancel" });
    }
  },
});
