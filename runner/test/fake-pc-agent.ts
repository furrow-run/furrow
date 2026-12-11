// A scripted computer-use agent for tests: does Ledgerly Desktop tasks only with screenshots, clicks at pixels,
// typing and keys (no app actions), inside Windows Sandbox. Like the other fake agents it reads the starting
// data to know which invoice or customer the task means, then finds each control on screen by its name.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { TASKS } from "../../tasks/index.ts";
import { startData } from "../../tasks/worlds.ts";
import { active, doubleInvoice, invoiceMath, oldestOverdue, topOwer } from "../../tasks/ledgerly/_lib.ts";
import type { Ledger } from "../../worlds/ledgerly/src/world/model.ts";

const link = process.argv[2] || process.env.FURROW_MCP_URL!;
const client = new Client({ name: "furrow-fake-pc-agent", version: "0.1.0" });
await client.connect(new StreamableHTTPClientTransport(new URL(link)));
const text = (r: any) => (r.content?.find((c: any) => c.type === "text")?.text as string) ?? "";
let screen = "";
const tool = async (name: string, args: Record<string, unknown> = {}) => {
  const r: any = await client.callTool({ name, arguments: args });
  screen = text(r);
  if (r.isError) throw new Error(`${name} failed: ${screen.slice(0, 300)}`);
  if (!r.content?.some((c: any) => c.type === "image")) throw new Error(`${name} returned no screenshot`);
  const err = /^error message "([^"]*)"/m.exec(screen);
  if (err) throw new Error(`The program said: ${err[1]}`);
  return screen;
};

// Controls are listed like: button "Record payment" at (812, 440) / field "Amount" = "" at (700, 380).
const where = (role: string, name: string) => {
  for (const line of screen.split("\n")) {
    const m = /^(button|button \(selected\)|field) "([^"]*)"(?: = "[^"]*")? at \((\d+), (\d+)\)$/.exec(line);
    if (m && m[1].startsWith(role) && m[2] === name) return { x: Number(m[3]), y: Number(m[4]) };
  }
  return null;
};
// Finds a control, scrolling the window down if it's below the fold.
async function find(role: string, name: string) {
  for (let i = 0; i < 8; i++) {
    const at = where(role, name);
    if (at) return at;
    await tool("scroll", { x: 700, y: 450, direction: "down", amount: 4 });
  }
  throw new Error(`No ${role} "${name}" on screen:\n${screen.slice(-1500)}`);
}
const click = async (role: string, name: string) => tool("click", await find(role, name));
const fill = async (label: string, value: string) => {
  await click("field", label);
  await tool("key", { key: "ctrl+a" });
  await tool("type", { text: value });
};
const openInvoice = async (number: string) => {
  await click("button", "Invoices");
  await fill("Find invoice or customer", number);
  await tool("key", { key: "enter" });
  await click("button", number);
};

const got = JSON.parse(text(await client.callTool({ name: "get_task", arguments: {} })));
const task = TASKS.find((t) => t.title === got.task && t.world === "desktop")!;
const l = startData(task) as Ledger;
const money = (cents: number) => (cents / 100).toFixed(2);
let answer: string | undefined;

await tool("screenshot");
switch (task.id) {
  case "desktop/update-email": {
    const who = active(l)[4];
    await click("button", "Customers");
    await click("button", who.name);
    await fill("Email", `billing@${who.email.split("@")[1]}`);
    await click("button", "Save details");
    break;
  }
  case "desktop/record-bank-payment": {
    const inv = oldestOverdue(l)[0];
    await openInvoice(inv.number);
    await fill("Amount", money(invoiceMath(l, inv).balance));
    await click("button", "Bank");
    await fill("Date received", "2026-06-29");
    await fill("Reference", "88412");
    await click("button", "Record payment");
    break;
  }
  case "desktop/void-double-invoice": {
    const twin = doubleInvoice(l)!.twin;
    await openInvoice(twin.number);
    await fill("Reason", "Duplicate of the invoice sent the day before");
    await click("button", "Void invoice");
    break;
  }
  case "desktop/send-draft": {
    await click("button", "Invoices");
    await click("button", "Draft");
    await click("button", l.invoices.find((i) => i.status === "draft")!.number);
    await click("button", "Send invoice");
    break;
  }
  case "desktop/answer-top-owed": {
    // Reads the screen like a person: the customers list shows what each one owes.
    await click("button", "Customers");
    answer = topOwer(l).name;
    break;
  }
  default:
    throw new Error(`No PC script for ${task.id}`);
}
await client.callTool({ name: "submit", arguments: answer ? { answer } : {} });
await client.close();
process.exit(0);
