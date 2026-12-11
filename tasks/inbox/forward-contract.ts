import { after, answered, changedOnly, check, inbox, isSent, newest, numberIn, sameText, sent, task, type Inbox } from "./_lib.ts";

const target = (b: Inbox) => newest(b.messages.filter((m) => m.subject.startsWith("Contract")));

export default task({
  id: "forward-contract",
  title: "Forward a contract to legal",
  instructions: () => 'Forward the newest contract email, with its attachment, to legal@birchlane.example with the note "Please review before Friday."',
  seed: "small",
  difficulty: "easy",
  tags: ["forward"],
  kind: "change",
  checks: (g) => {
    const f = sent(g).find((m) => m.to.includes("legal@birchlane.example"));
    return [
      check("forwarded to legal", Boolean(f && /^fwd:/i.test(f.subject) && /friday/i.test(f.body)), "not forwarded, or no note"),
      check("the attachment went along", Boolean(f && f.attachments.some((a) => a.name === "contract.txt")), "attachment missing"),
    ];
  },
  allowed: (c) => isSent(c),
  perfect: async ({ start, act }) => {
    await act("forward", { message_id: target(start).id, to: ["legal@birchlane.example"], body: "Please review before Friday." });
  },
});
