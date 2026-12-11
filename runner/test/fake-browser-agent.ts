// A scripted browser agent for tests: does 5 Ledgerly tasks only by looking, clicking and typing in the real
// screens (no app actions). It reads the starting data like the perfect agent, to know which invoice or customer
// the task means, then finds controls by their names in each `look`.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { TASKS } from "../../tasks/index.ts";
import { startData } from "../../tasks/worlds.ts";
import { doubleInvoice, invoiceMath, oldestOverdue, active } from "../../tasks/ledgerly/_lib.ts";
import type { Ledger } from "../../worlds/ledgerly/src/world/model.ts";
import { isOpen, type Helpdesk } from "../../worlds/helpdesk/src/world/index.ts";
import type { Inbox } from "../../worlds/inbox/src/world/index.ts";

const link = process.argv[2] || process.env.FURROW_MCP_URL!;
const client = new Client({ name: "furrow-fake-browser-agent", version: "0.1.0" });
await client.connect(new StreamableHTTPClientTransport(new URL(link)));
const text = (r: any) => (r.content?.find((c: any) => c.type === "text")?.text as string) ?? "";
let page = "";
const tool = async (name: string, args: Record<string, unknown> = {}) => {
  const r: any = await client.callTool({ name, arguments: args });
  page = text(r);
  if (r.isError) throw new Error(`${name} failed: ${page.slice(0, 300)}`);
  return page;
};
// The number of the control whose line matches, like `[12] button "Record payment"`.
const find = (role: string, name: string | RegExp) => {
  for (const line of page.split("\n")) {
    const m = /^\[(\d+)\] (\w+) "([^"]*)"/.exec(line);
    if (m && m[2] === role && (typeof name === "string" ? m[3] === name : name.test(m[3]))) return Number(m[1]);
  }
  throw new Error(`No ${role} "${name}" on the page:\n${page.slice(-1500)}`);
};
const click = (role: string, name: string | RegExp) => tool("click", { element: find(role, name) });
const type = (label: string, value: string) => tool("type", { element: find("field", label), text: value });
const choose = (label: string, option: string) => tool("choose", { element: find("dropdown", label), option });

const got = JSON.parse(text(await client.callTool({ name: "get_task", arguments: {} })));
const task = TASKS.find((t) => t.title === got.task)!;
const l = startData(task) as Ledger;
const money = (cents: number) => (cents / 100).toFixed(2);

await tool("look");
switch (task.id) {
  case "ledgerly/update-email": {
    const who = active(l)[4];
    await click("link", "Customers");
    await click("link", who.name);
    await type("Email", `billing@${who.email.split("@")[1]}`);
    await click("button", "Save details");
    break;
  }
  case "ledgerly/record-bank-payment": {
    const inv = oldestOverdue(l)[0];
    await type("Search invoices", inv.number);
    await click("button", "Filter");
    await click("link", inv.number);
    await type("Amount", money(invoiceMath(l, inv).balance));
    await choose("Method", "bank");
    await type("Date received", "2026-06-29");
    await type("Reference", "88412");
    await click("button", "Record payment");
    break;
  }
  case "ledgerly/send-draft": {
    await choose("Status", "draft");
    await click("button", "Filter");
    const draft = l.invoices.find((i) => i.status === "draft")!;
    await click("link", draft.number);
    await click("button", "Send invoice");
    break;
  }
  case "ledgerly/note-on-invoice": {
    const inv = oldestOverdue(l)[0];
    await tool("go_to", { path: `/invoices/${inv.id}` });
    await type("Note", "Customer promised payment by July 10.");
    await click("button", "Add note");
    break;
  }
  case "ledgerly/void-double-invoice": {
    const twin = doubleInvoice(l)!.twin;
    await type("Search invoices", twin.number);
    await click("button", "Filter");
    await click("link", twin.number);
    await type("Reason", "Duplicate of the invoice sent the day before");
    await click("button", "Void invoice");
    break;
  }
  case "crm/mark-lost": {
    const deal = (startData(task) as { deals: { stage: string; name: string }[] }).deals.filter((d) => d.stage === "proposal")[0];
    await type("Search deals", deal.name);
    await click("button", "Filter");
    await click("link", deal.name);
    await choose("New stage", "lost");
    await type("Reason (for won or lost)", "Went with a competitor");
    await click("button", "Move deal");
    break;
  }
  case "helpdesk/refund-macro": {
    const h = startData(task) as Helpdesk;
    const targets = h.tickets.filter((t) => isOpen(t) && /charged twice/i.test(t.subject));
    await choose("Status filter", "all open");
    await type("Search tickets", "charged twice");
    await click("button", "Filter");
    for (const t of targets) {
      await click("link", `${t.number} ${t.subject}`);
      await choose("Macro", "Refund issued");
      await click("button", "Apply macro");
      await tool("go_to", { path: "/?status=all_open&q=charged+twice" });
    }
    break;
  }
  case "inbox/reply-reschedule": {
    const b = startData(task) as Inbox;
    const m = b.messages.filter((x) => x.folder === "inbox" && x.subject === "Can we move our call?").sort((x, y) => (x.at < y.at ? 1 : x.at > y.at ? -1 : x.id < y.id ? 1 : -1))[0];
    await type("Search mail", "Can we move our call");
    await click("button", "Filter");
    await tool("go_to", { path: `/messages/${m.id}` });
    await type("Reply", "Thursday 3pm works for me.");
    await click("button", "Send reply");
    break;
  }
  default:
    throw new Error(`No browser script for ${task.id}`);
}
if (/role="alert"|That didn't work/.test(page)) throw new Error(page.slice(0, 500));
await client.callTool({ name: "submit", arguments: {} });
await client.close();
process.exit(0);
