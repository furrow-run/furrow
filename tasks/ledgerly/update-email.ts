import { check } from "../kit.ts";
import { active, changedOnly, task, type Ledger } from "./_lib.ts";

const who = (l: Ledger) => active(l)[4];
const newEmail = (l: Ledger) => `billing@${who(l).email.split("@")[1]}`;

export default task({
  id: "update-email",
  title: "Update a customer's billing email",
  instructions: (l) => `${who(l).name} asked us to send invoices to ${newEmail(l)} from now on. Update their email.`,
  seed: "small",
  difficulty: "easy",
  tags: ["customers"],
  kind: "change",
  checks: (g) => [check("email updated", g.end.customers.find((c) => c.id === who(g.start).id)?.email === newEmail(g.start), "email not changed to the new one")],
  allowed: (c, g) => changedOnly(c, "customers", who(g.start).id, ["email"]),
  perfect: async ({ start, act }) => {
    await act("update_customer", { customer_id: who(start).id, email: newEmail(start) });
  },
});
