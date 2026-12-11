import type { WorldDef } from "@furrow/world";
import type { Crm } from "./model";
import { SEEDS } from "./seeds";
import { ACTIONS } from "./actions";

export const CRM: WorldDef<Crm> = {
  name: "crm",
  title: "CRM",
  description: "A sales team's CRM: companies, contacts, deals through stages, calls, emails, meetings and notes.",
  seeds: SEEDS,
  actions: ACTIONS,
};

export * from "./model";
