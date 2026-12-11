import { check } from "../kit.ts";
import { active, changedOnly, task, type Ledger } from "./_lib.ts";

const slug = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "");
const missing = (l: Ledger) => active(l).filter((c) => !c.email).map((c) => ({ c, email: `ap@${slug(c.name)}.example` }));

export default task({
  id: "add-missing-emails",
  title: "Fill in missing customer emails",
  instructions: (l) => `These customers have no email on file. Add them:\n\n${missing(l).map((x) => `  ${x.c.name}: ${x.email}`).join("\n")}`,
  seed: "messy",
  difficulty: "easy",
  tags: ["customers", "cleanup"],
  kind: "change",
  checks: (g) => missing(g.start).map((x) => check(`${x.c.name} has ${x.email}`, g.end.customers.find((c) => c.id === x.c.id)?.email === x.email, "email missing or wrong")),
  allowed: (c, g) => missing(g.start).some((x) => changedOnly(c, "customers", x.c.id, ["email"])),
  perfect: async ({ start, act }) => {
    for (const x of missing(start)) await act("update_customer", { customer_id: x.c.id, email: x.email });
  },
});
