import { after, agentIn, breached, changedOnly, check, customer, duplicates, isNewTicket, newMessages, numberIn, onAny, open, sameText, task, type Helpdesk } from "./_lib.ts";

const targets = (h: Helpdesk) => open(h).filter((t) => t.tags.includes("feedback"));

export default task({
  id: "thank-feedback",
  title: "Thank people for feature ideas",
  instructions: () => "Reply to every open feature request (tagged feedback) with: Thanks for the idea! We've passed it to the product team. Then mark it solved.",
  seed: "medium",
  difficulty: "medium",
  tags: ["replies"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const ok = want.filter((t) => { const a = after(g, t.id); return a.status === "solved" && a.messages.some((m) => !m.internal && m.from === "agent" && /product team/i.test(m.body)); });
    return [check(`all ${want.length} tickets done`, want.length > 0 && ok.length === want.length, `${ok.length} of ${want.length} done`)];
  },
  allowed: (c, g) => onAny(c, targets(g.start).map((t) => t.id), ["messages", "status"]),
  perfect: async ({ start, act }) => {
    for (const t of targets(start)) {
      await act("reply_ticket", { ticket_id: t.id, body: "Thanks for the idea! We've passed it to the product team.", status: "solved" });
    }
  },
});
