// The world contract on Ledgerly, through the real HTTP handler and the real PGlite store.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "ledgerly-test-"));
const SECRET = "test-secret";
process.env.FURROW_WORLD_SECRET = SECRET;

let call: (method: string, path: string, body?: unknown, secret?: string) => Promise<{ status: number; json: any }>;
let world: typeof import("../src/world/index.ts");

before(async () => {
  const kit = await import("@furrow/world");
  world = await import("../src/world/index.ts");
  const { store } = await import("../src/lib/store.ts");
  const { loginUrl } = await import("../src/lib/config.ts");
  const handle = kit.worldHandler(world.LEDGERLY, store, { secret: SECRET, loginUrl });
  call = async (method, path, body, secret = SECRET) => {
    const req = new Request(`http://local/_furrow/${path}`, {
      method,
      headers: { "x-furrow-secret": secret, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const res = await handle(req, path.split("/"));
    return { status: res.status, json: await res.json() };
  };
});

test("wrong secret is refused (info stays open: it only describes the app)", async () => {
  assert.equal((await call("POST", "copies", { seed: "small" }, "nope")).status, 401);
  assert.equal((await call("GET", "info", undefined, "nope")).status, 200);
  const id = (await call("POST", "copies", { seed: "small" })).json.copyId;
  assert.equal((await call("GET", `copies/${id}/state`, undefined, "nope")).status, 401);
});

test("info lists the seeds and actions", async () => {
  const { json } = await call("GET", "info");
  assert.equal(json.name, "ledgerly");
  assert.deepEqual(json.seeds.map((s: { name: string }) => s.name), ["small", "medium", "messy", "linked"]);
  for (const a of ["list_customers", "get_customer", "create_customer", "update_customer", "merge_customers", "list_invoices", "get_invoice", "create_invoice", "update_invoice", "void_invoice", "record_payment", "send_reminder", "add_note"]) {
    assert.ok(json.actions.some((x: { name: string }) => x.name === a), a);
  }
});

test("same seed and number give the same data; another number gives different data", () => {
  for (const seed of ["small", "medium", "messy"] as const) {
    const a = world.LEDGERLY.seeds[seed].make(1);
    const b = world.LEDGERLY.seeds[seed].make(1);
    const c = world.LEDGERLY.seeds[seed].make(2);
    assert.deepEqual(a, b);
    assert.notDeepEqual(a, c);
  }
});

test("seeds have the right shape", () => {
  const small = world.LEDGERLY.seeds.small.make(1);
  assert.equal(small.customers.length, 8);
  assert.equal(small.invoices.length, 26);
  const states = small.invoices.map((i) => world.invoiceMath(small, i).state);
  assert.ok(states.includes("paid") && states.includes("overdue"), "small has paid and overdue invoices");
  const messy = world.LEDGERLY.seeds.messy.make(1);
  assert.ok(messy.customers.some((c) => c.email === ""), "messy has customers without email");
  assert.equal(messy.invoices.filter((i) => i.taxRate === 0).length, 3, "messy has 3 zero-tax invoices");
  assert.equal(messy.invoices.filter((i) => i.status === "draft").length, 1, "messy has a draft");
  assert.equal(messy.customers.length, 18, "messy has 2 duplicate customers");
});

test("make a copy, change it, reset it: exactly the seed data again", async () => {
  const made = await call("POST", "copies", { seed: "small", seedNumber: 1 });
  assert.equal(made.status, 200);
  const id = made.json.copyId;
  assert.match(made.json.loginUrl, /\/open\?copy=/);
  const fresh = (await call("GET", `copies/${id}/state`)).json;
  assert.deepEqual(fresh.data, world.LEDGERLY.seeds.small.make(1));

  const cust = await call("POST", `copies/${id}/actions/create_customer`, { input: { name: "Test Co", email: "a@test.example" } });
  assert.equal(cust.status, 200);
  const unpaid = (await call("POST", `copies/${id}/actions/list_invoices`, { input: { status: "overdue" } })).json.result;
  const pay = await call("POST", `copies/${id}/actions/record_payment`, { input: { invoice_id: unpaid[0].number, amount: unpaid[0].balance, method: "bank" } });
  assert.equal(pay.status, 200);
  assert.equal(pay.json.result.status, "paid");
  const changed = (await call("GET", `copies/${id}/state`)).json.data;
  assert.notDeepEqual(changed, fresh.data);

  assert.equal((await call("POST", `copies/${id}/reset`)).status, 200);
  assert.deepEqual((await call("GET", `copies/${id}/state`)).json.data, fresh.data);
});

test("a refused action changes nothing", async () => {
  const id = (await call("POST", "copies", { seed: "small" })).json.copyId;
  const before = (await call("GET", `copies/${id}/state`)).json.data;
  const bad = await call("POST", `copies/${id}/actions/record_payment`, { input: { invoice_id: "INV-9999", amount: 5, method: "bank" } });
  assert.equal(bad.status, 400);
  assert.match(bad.json.error, /No invoice/);
  const wrongInput = await call("POST", `copies/${id}/actions/create_customer`, { input: { email: "x@y.co" } });
  assert.equal(wrongInput.status, 400);
  assert.match(wrongInput.json.error, /name is required/);
  assert.deepEqual((await call("GET", `copies/${id}/state`)).json.data, before);
});

test("two copies never see each other's data", async () => {
  const a = (await call("POST", "copies", { seed: "medium" })).json.copyId;
  const b = (await call("POST", "copies", { seed: "medium" })).json.copyId;
  await call("POST", `copies/${a}/actions/create_customer`, { input: { name: "Only In A" } });
  const inB = (await call("POST", `copies/${b}/actions/list_customers`, { input: { query: "Only In A" } })).json.result;
  assert.equal(inB.length, 0);
  const inA = (await call("POST", `copies/${a}/actions/list_customers`, { input: { query: "Only In A" } })).json.result;
  assert.equal(inA.length, 1);
  await call("DELETE", `copies/${a}`);
  assert.equal((await call("GET", `copies/${a}/state`)).status, 404);
  assert.equal((await call("GET", `copies/${b}/state`)).status, 200);
});

test("setup steps run before the copy is handed out", async () => {
  const made = await call("POST", "copies", { seed: "small", setup: [{ action: "create_customer", input: { name: "Setup Co" } }] });
  const list = (await call("POST", `copies/${made.json.copyId}/actions/list_customers`, { input: { query: "Setup Co" } })).json.result;
  assert.equal(list.length, 1);
  const bad = await call("POST", "copies", { seed: "small", setup: [{ action: "void_invoice", input: { invoice_id: "nope", reason: "x" } }] });
  assert.equal(bad.status, 400);
});

test("100 copies made and deleted in under 10 seconds", async () => {
  const t = Date.now();
  const ids: string[] = [];
  for (let i = 0; i < 100; i++) ids.push((await call("POST", "copies", { seed: "medium", seedNumber: 1 })).json.copyId);
  for (const id of ids) assert.equal((await call("DELETE", `copies/${id}`)).status, 200);
  const ms = Date.now() - t;
  console.log(`100 copies made and deleted in ${ms} ms`);
  assert.ok(ms < 10_000, `took ${ms} ms`);
});
