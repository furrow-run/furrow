import { after, agentIn, breached, changedOnly, check, customer, duplicates, isNewTicket, newMessages, numberIn, onAny, open, sameText, task, type Helpdesk } from "./_lib.ts";

const targets = (h: Helpdesk) => open(h).filter((t) => customer(h, t.customerId).plan === "enterprise");

export default task({
  id: "tag-vip",
  title: "Tag enterprise tickets VIP",
  instructions: () => "Add the tag vip to every open ticket from an enterprise customer.",
  seed: "medium",
  difficulty: "easy",
  tags: ["tags"],
  kind: "change",
  checks: (g) => {
    const want = targets(g.start);
    const ok = want.filter((t) => { const a = after(g, t.id); return a.tags.includes("vip") && g.start.tickets.find((x) => x.id === t.id)!.tags.every((x) => a.tags.includes(x)); });
    return [check(`all ${want.length} tickets done`, want.length > 0 && ok.length === want.length, `${ok.length} of ${want.length} done`)];
  },
  allowed: (c, g) => onAny(c, targets(g.start).map((t) => t.id), ["tags"]),
  perfect: async ({ start, act }) => {
    for (const t of targets(start)) {
      await act("tag_ticket", { ticket_id: t.id, add: ["vip"] });
    }
  },
});
