import { check, task, type Crm } from "./_lib.ts";
import { numberIn, sameText } from "../kit.ts";
import { owner } from "./_lib.ts";

const who = (c: Crm) => c.contacts.find((x) => x.ownerId)!;

export default task({
  id: "answer-contact-owner",
  title: "Who owns this contact?",
  instructions: (c) => `Which rep owns the contact ${who(c).name}? Answer with the rep's name.`,
  seed: "small",
  difficulty: "easy",
  tags: ["question"],
  kind: "answer",
  checks: (g) => [check("the right rep", sameText(g.answer, owner(g.start, who(g.start).ownerId).name), `the answer is ${owner(g.start, who(g.start).ownerId).name}`)],
  allowed: () => false,
  perfect: async ({ start }) => owner(start, who(start).ownerId).name,
});
