import { after, agentIn, breached, changedOnly, check, customer, duplicates, isNewTicket, newMessages, numberIn, onAny, open, sameText, task, type Helpdesk } from "./_lib.ts";

const targets = (h: Helpdesk) => open(h).filter((t) => t.tags.includes("login"));

export default task({
  id: "login-macro",
  title: "Send password steps",
  instructions: () => "Answer every open login ticket with the Password reset steps macro.",
  seed: "medium",
  difficulty: "easy",
  tags: ["macros"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const ok = want.filter((t) => { const a = after(g, t.id); return a.messages.some((m) => /forgot password/i.test(m.body)) && a.status === "pending"; });
    return [check(`all ${want.length} tickets done`, want.length > 0 && ok.length === want.length, `${ok.length} of ${want.length} done`)];
  },
  allowed: (c, g) => onAny(c, targets(g.start).map((t) => t.id), ["messages", "status", "tags"]),
  perfect: async ({ start, act }) => {
    for (const t of targets(start)) {
      await act("apply_macro", { ticket_id: t.id, macro_id: "mc_login" });
    }
  },
});
