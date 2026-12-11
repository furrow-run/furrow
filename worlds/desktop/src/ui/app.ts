// Ledgerly Desktop's screens: invoices, one invoice, customers, one customer. Every change goes through
// window.books.act (the same actions as Ledgerly). Plain buttons and labelled fields only, so the program can be
// used with a mouse and keyboard and nothing else (no dropdown pop-ups).

type Act = { ok: true; result: any } | { ok: false; error: string };
declare global {
  interface Window {
    books: { data: () => Promise<any>; act: (name: string, input: unknown) => Promise<Act> };
    __controls: () => { role: string; name: string; value?: string; x: number; y: number; w: number; h: number }[];
  }
}

type View = { page: "invoices"; filter: string; search: string } | { page: "invoice"; id: string } | { page: "customers"; search: string } | { page: "customer"; id: string };

let view: View = { page: "invoices", filter: "all", search: "" };
let message: { kind: "ok" | "error"; text: string } | null = null;
// Form choices that live outside the fields (payment method buttons).
let method = "bank";

const root = document.getElementById("root")!;
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const money = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const val = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value.trim() ?? "";

async function act(name: string, input: Record<string, unknown>, done: string) {
  const res = await window.books.act(name, Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined && v !== "")));
  message = res.ok ? { kind: "ok", text: done } : { kind: "error", text: res.error };
  await render();
}
const get = async (name: string, input: Record<string, unknown> = {}) => {
  const r = await window.books.act(name, input);
  if (!r.ok) throw new Error(r.error);
  return r.result;
};

function go(v: View) {
  view = v;
  message = null;
  void render();
}

const badge = (s: string) => `<span class="badge b-${esc(s)}">${esc(s)}</span>`;
const field = (id: string, label: string, value = "", wide = false) =>
  `<label class="field${wide ? " wide" : ""}"><span>${esc(label)}</span><input id="${id}" aria-label="${esc(label)}" value="${esc(value)}" spellcheck="false"></label>`;
const btn = (id: string, label: string, kind = "") => `<button id="${id}" class="btn ${kind}">${esc(label)}</button>`;

async function render() {
  const data = await window.books.data();
  const today = data.company.today;
  let body = "";
  if (view.page === "invoices") body = await invoicesPage();
  if (view.page === "invoice") body = await invoicePage(view.id);
  if (view.page === "customers") body = await customersPage();
  if (view.page === "customer") body = await customerPage(view.id);
  const on = (p: string) => (view.page.startsWith(p) ? " on" : "");
  root.innerHTML = `
    <aside class="side">
      <div class="brand">Ledgerly<small>Desktop</small></div>
      <button class="nav${on("invoice")}" id="nav-invoices">Invoices</button>
      <button class="nav${on("customer")}" id="nav-customers">Customers</button>
      <div class="co">${esc(data.company.name)}<br>Today ${esc(today)}</div>
    </aside>
    <main class="main">
      ${message ? `<div class="msg ${message.kind}" role="${message.kind === "error" ? "alert" : "status"}">${esc(message.text)}</div>` : ""}
      ${body}
    </main>`;
  wire();
}

/* ---------- Invoices ---------- */

const FILTERS = ["all", "draft", "open", "overdue", "paid", "void"];

async function invoicesPage() {
  const v = view as Extract<View, { page: "invoices" }>;
  const all: any[] = await get("list_invoices", v.filter === "all" ? {} : { status: v.filter });
  const q = v.search.toLowerCase();
  const rows = all.filter((i) => !q || i.number.toLowerCase().includes(q) || i.customer_name.toLowerCase().includes(q));
  return `
    <h1>Invoices</h1>
    <div class="bar">
      <div class="tabs" role="group" aria-label="Show">${FILTERS.map((f) => `<button class="tab${f === v.filter ? " on" : ""}" data-filter="${f}">${f}</button>`).join("")}</div>
      ${field("search", "Find invoice or customer", v.search)}
      ${btn("do-search", "Find")}
    </div>
    <table>
      <thead><tr><th>Invoice</th><th>Customer</th><th>Issued</th><th>Due</th><th class="r">Total</th><th class="r">Balance</th><th>Status</th></tr></thead>
      <tbody>${rows
        .map(
          (i) =>
            `<tr><td><button class="link" data-invoice="${esc(i.id)}">${esc(i.number)}</button></td><td>${esc(i.customer_name)}</td><td>${esc(i.issued_at)}</td><td>${esc(i.due_at)}</td><td class="r">${money(i.total)}</td><td class="r">${money(i.balance)}</td><td>${badge(i.status)}${i.days_overdue > 0 ? ` <small>${i.days_overdue} days late</small>` : ""}</td></tr>`,
        )
        .join("")}</tbody>
    </table>
    ${rows.length ? "" : `<p class="muted">No invoices.</p>`}`;
}

async function invoicePage(id: string) {
  const i = await get("get_invoice", { invoice_id: id });
  const unpaid = i.status === "open" || i.status === "overdue";
  return `
    <button class="back" id="back-invoices">Back to invoices</button>
    <h1>${esc(i.number)} ${badge(i.status)}</h1>
    <p class="sub"><button class="link" data-customer="${esc(i.customer_id)}">${esc(i.customer_name)}</button> · issued ${esc(i.issued_at)} · due ${esc(i.due_at)}${i.void_reason ? ` · void: ${esc(i.void_reason)}` : ""}</p>
    <div class="cols">
      <div>
        <section class="panel"><h2>Lines</h2>
          <table><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Price</th><th class="r">Amount</th></tr></thead>
          <tbody>${i.lines.map((l: any) => `<tr><td>${esc(l.description)}</td><td class="r">${l.quantity}</td><td class="r">${money(l.unit_price)}</td><td class="r">${money(l.amount)}</td></tr>`).join("")}</tbody></table>
          <p class="sum">Subtotal ${money(i.subtotal)} · Tax ${i.tax_rate}% ${money(i.tax)} · <b>Total ${money(i.total)}</b> · Paid ${money(i.paid)} · <b>Balance ${money(i.balance)}</b></p>
        </section>
        <section class="panel"><h2>Payments</h2>${i.payments.length ? `<ul>${i.payments.map((p: any) => `<li>${esc(p.paid_at)} · ${money(p.amount)} · ${esc(p.method)}${p.reference ? ` · ref ${esc(p.reference)}` : ""}</li>`).join("")}</ul>` : `<p class="muted">None yet.</p>`}</section>
        <section class="panel"><h2>Reminders</h2>${i.reminders.length ? `<ul>${i.reminders.map((r: any) => `<li>${esc(r.sent_at)} to ${esc(r.to)}</li>`).join("")}</ul>` : `<p class="muted">None sent.</p>`}</section>
        <section class="panel"><h2>Notes</h2>${i.notes.length ? `<ul>${i.notes.map((n: any) => `<li>${esc(n.at)}: ${esc(n.text)}</li>`).join("")}</ul>` : ""}
          <div class="row">${field("note", "Note", "", true)}${btn("add-note", "Add note")}</div></section>
      </div>
      <div>
        ${i.status === "draft" ? `<section class="panel"><h2>Draft</h2>${btn("send-invoice", "Send invoice", "primary")}</section>` : ""}
        ${
          unpaid
            ? `<section class="panel"><h2>Record payment</h2>
          ${field("amount", "Amount", "")}
          <div class="field"><span>Method</span><div class="tabs" role="group" aria-label="Method">${["bank", "card", "check", "cash"].map((m) => `<button class="tab${m === method ? " on" : ""}" data-method="${m}" aria-pressed="${m === method}">${m}</button>`).join("")}</div></div>
          ${field("paid-at", "Date received", "")}
          ${field("reference", "Reference", "")}
          ${btn("record-payment", "Record payment", "primary")}</section>
        <section class="panel"><h2>Reminder</h2>${field("reminder", "Message (optional)", "", true)}${btn("send-reminder", "Send reminder")}</section>`
            : ""
        }
        ${
          i.status !== "void" && i.status !== "paid"
            ? `<section class="panel"><h2>Invoice details</h2>${field("due", "Due date", i.due_at)}${field("tax", "Tax rate (%)", String(i.tax_rate))}${btn("save-details", "Save invoice details")}</section>`
            : ""
        }
        ${i.status !== "void" && i.paid === 0 ? `<section class="panel"><h2>Void</h2>${field("void-reason", "Reason", "", true)}${btn("void", "Void invoice", "danger")}</section>` : ""}
      </div>
    </div>`;
}

/* ---------- Customers ---------- */

async function customersPage() {
  const v = view as Extract<View, { page: "customers" }>;
  const rows: any[] = await get("list_customers", v.search ? { query: v.search } : {});
  return `
    <h1>Customers</h1>
    <div class="bar">${field("csearch", "Find customer", v.search)}${btn("do-csearch", "Find")}</div>
    <table>
      <thead><tr><th>Customer</th><th>Email</th><th class="r">Invoices</th><th class="r">Open</th><th class="r">Overdue</th></tr></thead>
      <tbody>${rows.map((c) => `<tr><td><button class="link" data-customer="${esc(c.id)}">${esc(c.name)}</button></td><td>${esc(c.email) || `<span class="muted">none</span>`}</td><td class="r">${c.invoice_count}</td><td class="r">${money(c.open_balance)}</td><td class="r">${money(c.overdue_balance)}</td></tr>`).join("")}</tbody>
    </table>`;
}

async function customerPage(id: string) {
  const c = await get("get_customer", { customer_id: id });
  return `
    <button class="back" id="back-customers">Back to customers</button>
    <h1>${esc(c.name)}</h1>
    <p class="sub">Open ${money(c.open_balance)} · overdue ${money(c.overdue_balance)} · customer since ${esc(c.created_at)}</p>
    <div class="cols">
      <div>
        <section class="panel"><h2>Invoices</h2>
          <table><tbody>${c.invoices.map((i: any) => `<tr><td><button class="link" data-invoice="${esc(i.id)}">${esc(i.number)}</button></td><td>${esc(i.due_at)}</td><td class="r">${money(i.balance)}</td><td>${badge(i.status)}</td></tr>`).join("")}</tbody></table></section>
        <section class="panel"><h2>Notes</h2>${c.notes.length ? `<ul>${c.notes.map((n: any) => `<li>${esc(n.at)}: ${esc(n.text)}</li>`).join("")}</ul>` : ""}
          <div class="row">${field("cnote", "Note", "", true)}${btn("add-cnote", "Add note")}</div></section>
      </div>
      <div>
        <section class="panel"><h2>Details</h2>
          ${field("c-name", "Name", c.name)}${field("c-email", "Email", c.email)}${field("c-phone", "Phone", c.phone)}${field("c-address", "Address", c.address, true)}
          ${btn("save-customer", "Save details", "primary")}</section>
      </div>
    </div>`;
}

/* ---------- Wiring ---------- */

function on(id: string, fn: () => void) {
  document.getElementById(id)?.addEventListener("click", fn);
}
function enter(id: string, fn: () => void) {
  document.getElementById(id)?.addEventListener("keydown", (e) => {
    if ((e as KeyboardEvent).key === "Enter") fn();
  });
}

function wire() {
  on("nav-invoices", () => go({ page: "invoices", filter: "all", search: "" }));
  on("nav-customers", () => go({ page: "customers", search: "" }));
  on("back-invoices", () => go({ page: "invoices", filter: "all", search: "" }));
  on("back-customers", () => go({ page: "customers", search: "" }));
  document.querySelectorAll<HTMLElement>("[data-invoice]").forEach((b) => b.addEventListener("click", () => go({ page: "invoice", id: b.dataset.invoice! })));
  document.querySelectorAll<HTMLElement>("[data-customer]").forEach((b) => b.addEventListener("click", () => go({ page: "customer", id: b.dataset.customer! })));
  document.querySelectorAll<HTMLElement>("[data-filter]").forEach((b) =>
    b.addEventListener("click", () => go({ page: "invoices", filter: b.dataset.filter!, search: val("search") })),
  );
  const find = () => go({ page: "invoices", filter: (view as any).filter ?? "all", search: val("search") });
  on("do-search", find);
  enter("search", find);
  const cfind = () => go({ page: "customers", search: val("csearch") });
  on("do-csearch", cfind);
  enter("csearch", cfind);
  document.querySelectorAll<HTMLElement>("[data-method]").forEach((b) =>
    b.addEventListener("click", () => {
      method = b.dataset.method!;
      document.querySelectorAll<HTMLElement>("[data-method]").forEach((x) => {
        x.classList.toggle("on", x === b);
        x.setAttribute("aria-pressed", String(x === b));
      });
    }),
  );
  if (view.page === "invoice") {
    const id = view.id;
    on("add-note", () => act("add_note", { on: "invoice", target_id: id, text: val("note") }, "Note added."));
    on("send-invoice", () => act("send_invoice", { invoice_id: id }, "Invoice sent."));
    on("record-payment", () => {
      const amount = Number(val("amount").replace(/[$,\s]/g, ""));
      void act("record_payment", { invoice_id: id, amount: Number.isFinite(amount) && amount > 0 ? amount : undefined, method, paid_at: val("paid-at"), reference: val("reference") }, "Payment recorded.");
    });
    on("send-reminder", () => act("send_reminder", { invoice_id: id, message: val("reminder") }, "Reminder sent."));
    on("save-details", () => {
      const tax = Number(val("tax").replace("%", ""));
      void act("update_invoice", { invoice_id: id, due_at: val("due"), tax_rate: val("tax") === "" || !Number.isFinite(tax) ? undefined : tax }, "Invoice details saved.");
    });
    on("void", () => act("void_invoice", { invoice_id: id, reason: val("void-reason") }, "Invoice voided."));
  }
  if (view.page === "customer") {
    const id = view.id;
    on("add-cnote", () => act("add_note", { on: "customer", target_id: id, text: val("cnote") }, "Note added."));
    on("save-customer", () => act("update_customer", { customer_id: id, name: val("c-name"), email: val("c-email"), phone: val("c-phone"), address: val("c-address") }, "Details saved."));
  }
}

// For Furrow's helper: every visible control with its role, name and place (CSS pixels in the window).
window.__controls = () => {
  const out: ReturnType<Window["__controls"]> = [];
  for (const e of Array.from(document.querySelectorAll<HTMLElement>("button, input"))) {
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) continue;
    const input = e.tagName === "INPUT";
    const name = (e.getAttribute("aria-label") || e.innerText || "").trim().replace(/\s+/g, " ");
    const pressed = e.getAttribute("aria-pressed") === "true" || e.classList.contains("on");
    out.push({ role: input ? "field" : pressed ? "button (selected)" : "button", name, value: input ? (e as HTMLInputElement).value : undefined, x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height });
  }
  // The program's last message (what a person would read at the top of the window).
  const msg = document.querySelector<HTMLElement>(".msg");
  if (msg) {
    const r = msg.getBoundingClientRect();
    out.unshift({ role: msg.classList.contains("error") ? "error message" : "message", name: msg.innerText.trim(), x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height });
  }
  return out;
};

void render();
