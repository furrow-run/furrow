import { after, answered, changedOnly, check, inbox, isSent, newest, numberIn, sameText, sent, task, type Inbox } from "./_lib.ts";

export default task({
  id: "send-email",
  title: "Send an email",
  instructions: () => 'Email omar@cedarco.example (copy priya@atlasgroup.example) with the subject "Kickoff on Monday" and the message "Kickoff is Monday at 10am in the big room."',
  seed: "small",
  difficulty: "easy",
  tags: ["send"],
  kind: "change",
  checks: (g) => {
    const m = sent(g)[0];
    return [
      check("sent to Omar, copying Priya", Boolean(m && m.to.includes("omar@cedarco.example") && m.cc.includes("priya@atlasgroup.example")), "wrong recipients"),
      check("subject and message", Boolean(m && /kickoff on monday/i.test(m.subject) && /10am/i.test(m.body)), "wrong subject or message"),
      check("one email", sent(g).length === 1, `${sent(g).length} sent`),
    ];
  },
  allowed: (c) => isSent(c),
  perfect: async ({ act }) => {
    await act("send_email", { to: ["omar@cedarco.example"], cc: ["priya@atlasgroup.example"], subject: "Kickoff on Monday", body: "Kickoff is Monday at 10am in the big room." });
  },
});
