// Ledgerly Desktop: Furrow's first PC world. A small Windows invoicing program (Electron) with its own data file,
// run inside Windows Sandbox on the user's PC. It keeps the same books as Ledgerly (same seeds, same rules), so
// tasks and graders carry over; it just has fewer features and a desktop window instead of web pages.
import type { WorldDef } from "@furrow/world";
import { LEDGERLY } from "../../ledgerly/src/world/index";
import type { Ledger } from "../../ledgerly/src/world/model";

// What the program can do (its screens call these). Ledgerly's other actions (merges, new invoices, line edits)
// aren't in the desktop program; the world keeps them only for task setup steps (like making a draft).
export const DESKTOP_ACTIONS = ["list_customers", "get_customer", "update_customer", "list_invoices", "get_invoice", "update_invoice", "send_invoice", "void_invoice", "record_payment", "send_reminder", "add_note"];

export const DESKTOP: WorldDef<Ledger> = {
  name: "desktop",
  title: "Ledgerly Desktop",
  description: "A small Windows invoicing program with its own data file: invoices, payments, reminders, customers and notes. PC mode only: it runs in Windows Sandbox and the agent sees the screen.",
  seeds: LEDGERLY.seeds,
  actions: LEDGERLY.actions,
};

export type { Ledger };
