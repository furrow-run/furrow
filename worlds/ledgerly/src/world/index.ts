import type { WorldDef } from "@furrow/world";
import type { Ledger } from "./model";
import { SEEDS } from "./seeds";
import { ACTIONS } from "./actions";

export const LEDGERLY: WorldDef<Ledger> = {
  name: "ledgerly",
  title: "Ledgerly",
  description: "Invoicing for a small business: customers, invoices, payments, reminders and notes.",
  seeds: SEEDS,
  actions: ACTIONS,
};

export * from "./model";
