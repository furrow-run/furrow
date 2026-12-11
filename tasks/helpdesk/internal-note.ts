import { after, agentIn, breached, changedOnly, check, customer, duplicates, isNewTicket, newMessages, numberIn, onAny, open, sameText, task, type Helpdesk } from "./_lib.ts";

const target = (h: Helpdesk) => open(h)[0];

export default task({
  id: "internal-note",
  title: "Leave an internal note",
  instructions: (h) => `Add an internal note on ticket ${target(h).number}: "Waiting on engineering." The customer must not see it.`,
  seed: "small",
  difficulty: "easy",
  tags: ["notes"],
  kind: "change",
  checks: (g) => {
    const m = newMessages(g, target(g.start).id);
    return [check("an internal note, not a reply", m.length === 1 && m[0].internal && /engineering/i.test(m[0].body), "no internal note, or the customer would see it")];
  },
  allowed: (c, g) => changedOnly(c, target(g.start).id, ["messages"]),
  perfect: async ({ start, act }) => {
    await act("add_internal_note", { ticket_id: target(start).number, body: "Waiting on engineering." });
  },
});
