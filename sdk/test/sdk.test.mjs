// @furrow-run/sdk, tested from the built package (dist), the way an app maker uses it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { ActionError, defineWorld, makeTicket, memoryStore, postgresStore, worldClient } from "../dist/index.js";
import { furrowRoutes } from "../dist/next.js";
import { furrowExpress } from "../dist/express.js";
import { createServer } from "node:http";

const SECRET = "app-secret-123";

// A tiny app: a list of todos.
const world = defineWorld({
  name: "todos",
  title: "Todos",
  description: "A to-do list.",
  seeds: { default: { description: "Three todos", make: () => ({ todos: [{ id: "1", text: "Buy milk", done: false }, { id: "2", text: "Call Sam", done: false }, { id: "3", text: "Pay rent", done: true }] }) } },
  actions: [
    { name: "list_todos", description: "List todos", readOnly: true, input: { type: "object", properties: {} }, run: (d) => d.todos },
    {
      name: "complete",
      description: "Mark a todo done",
      input: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
      run: (d, i) => {
        const t = d.todos.find((x) => x.id === i.id);
        if (!t) throw new ActionError(`No todo ${i.id}`);
        t.done = true;
        return t;
      },
    },
  ],
});

const routes = furrowRoutes(world, { secret: SECRET, appId: "app_1" });
const call = (method, path, { headers = {}, body } = {}) =>
  routes[method === "DELETE" ? "DELETE" : method === "GET" ? "GET" : "POST"](
    new Request(`http://x/_furrow/${path}`, { method, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }),
    { params: Promise.resolve({ path: path.split("/") }) },
  ).then(async (r) => ({ status: r.status, json: await r.json() }));

const ticket = (over = {}) => makeTicket(SECRET, { app: "app_1", nonce: crypto.randomUUID(), exp: Date.now() + 60_000, ...over });

test("info is open; making a copy needs the secret or a ticket", async () => {
  assert.equal((await call("GET", "info")).status, 200);
  assert.equal((await call("POST", "copies", { body: { seed: "default" } })).status, 401);
  assert.equal((await call("POST", "copies", { headers: { "x-furrow-secret": SECRET }, body: { seed: "default" } })).status, 200);
});

test("tickets: good once; wrong signature, expired, other app and reused ones are refused", async () => {
  const good = await ticket();
  const made = await call("POST", "copies", { headers: { "x-furrow-ticket": good }, body: { seed: "default" } });
  assert.equal(made.status, 200);
  assert.ok(made.json.copyToken);
  const again = await call("POST", "copies", { headers: { "x-furrow-ticket": good }, body: { seed: "default" } });
  assert.equal(again.status, 401);
  assert.match(again.json.error, /already used/);
  assert.match((await call("POST", "copies", { headers: { "x-furrow-ticket": await makeTicket("other-secret", { app: "app_1", nonce: "n", exp: Date.now() + 9e4 }) }, body: { seed: "default" } })).json.error, /isn't signed/);
  assert.match((await call("POST", "copies", { headers: { "x-furrow-ticket": await ticket({ exp: Date.now() - 1 }) }, body: { seed: "default" } })).json.error, /expired/);
  assert.match((await call("POST", "copies", { headers: { "x-furrow-ticket": await ticket({ app: "app_2" }) }, body: { seed: "default" } })).json.error, /another app/);
});

test("copy tokens open only their own copy", async () => {
  const a = (await call("POST", "copies", { headers: { "x-furrow-ticket": await ticket() }, body: { seed: "default" } })).json;
  const b = (await call("POST", "copies", { headers: { "x-furrow-ticket": await ticket() }, body: { seed: "default" } })).json;
  assert.equal((await call("POST", `copies/${a.copyId}/actions/complete`, { headers: { "x-furrow-copy-token": a.copyToken }, body: { input: { id: "1" } } })).status, 200);
  assert.equal((await call("GET", `copies/${b.copyId}/state`, { headers: { "x-furrow-copy-token": a.copyToken } })).status, 401);
  const stateB = await call("GET", `copies/${b.copyId}/state`, { headers: { "x-furrow-copy-token": b.copyToken } });
  assert.equal(stateB.json.data.todos[0].done, false, "copy B didn't see copy A's change");
});

test("the client uses a ticket for the copy and the copy token after", async () => {
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const c of req) body += c;
    const path = req.url.replace(/^\/_furrow\//, "");
    const out = await routes[req.method === "GET" ? "GET" : req.method === "DELETE" ? "DELETE" : "POST"](
      new Request(`http://x${req.url}`, { method: req.method, headers: req.headers, body: body || undefined }),
      { params: Promise.resolve({ path: path.split("/") }) },
    );
    res.writeHead(out.status, { "content-type": "application/json" });
    res.end(await out.text());
  });
  await new Promise((r) => server.listen(0, r));
  try {
    const w = worldClient({ url: `http://localhost:${server.address().port}`, ticket: () => ticket() });
    const { copyId } = await w.makeCopy("default");
    const r = await w.act(copyId, "complete", { id: "2" });
    assert.equal(r.result.done, true);
    assert.deepEqual(await w.act(copyId, "complete", { id: "9" }), { error: "No todo 9" });
    assert.equal((await w.state(copyId)).data.todos[1].done, true);
    await w.deleteCopy(copyId);
  } finally {
    server.close();
  }
});

test("express middleware answers /_furrow/ and passes everything else on", async () => {
  const mw = furrowExpress(world, { secret: SECRET, store: memoryStore() });
  const fakeReq = (method, url, body) => Object.assign(Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []), { method, url, headers: { "x-furrow-secret": SECRET, "content-type": "application/json" } });
  const fakeRes = () => {
    const r = { statusCode: 200, headers: {}, body: "", setHeader: (k, v) => (r.headers[k] = v), end: (b) => (r.body = b ?? "") };
    return r;
  };
  let passed = false;
  await mw(fakeReq("GET", "/home"), fakeRes(), () => (passed = true));
  assert.ok(passed);
  const res = fakeRes();
  await mw(fakeReq("POST", "/_furrow/copies", { seed: "default" }), res, (e) => assert.fail(e));
  assert.equal(res.statusCode, 200);
  const { copyId } = JSON.parse(res.body);
  const res2 = fakeRes();
  await mw(fakeReq("POST", `/_furrow/copies/${copyId}/actions/list_todos`, { input: {} }), res2, (e) => assert.fail(e));
  assert.equal(JSON.parse(res2.body).result.length, 3);
});

/* ---------------- Several servers (Vercel and the like) ---------------- */

// One server of the app: its own memory, and whatever store it's given.
const serverOf = (store, w = world) => {
  const r = furrowRoutes(w, { secret: SECRET, appId: "app_1", ...(store ? { store } : {}) });
  return (method, path, { headers = {}, body } = {}) =>
    r[method](new Request(`http://x/_furrow/${path}`, { method, headers: { "x-furrow-secret": SECRET, ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), {
      params: Promise.resolve({ path: path.split("/") }),
    }).then(async (res) => ({ status: res.status, json: await res.json() }));
};

test("in memory, a copy made on one server isn't on the next one", async () => {
  const a = serverOf(), b = serverOf();
  const made = await a("POST", "copies", { body: { seed: "default" } });
  assert.equal((await a("GET", `copies/${made.json.copyId}/state`)).status, 200);
  assert.equal((await b("GET", `copies/${made.json.copyId}/state`)).status, 404);
});

test("with postgresStore, servers share copies, tickets and changes", async () => {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite();
  const counter = defineWorld({
    ...world,
    seeds: { default: { description: "A list", make: () => ({ list: [], "z first": 1, a: null }) } },
    actions: [{ name: "add", description: "Add", input: { type: "object", properties: { n: { type: "integer" } } }, run: (d, i) => void d.list.push(i.n) }],
  });
  // Each server has its own store object, like each has its own memory. One driver answers { rows }, the other a list.
  const a = serverOf(postgresStore((q, p) => db.query(q, p)), counter);
  const b = serverOf(postgresStore(async (q, p) => (await db.query(q, p)).rows), counter);
  const [made, other] = await Promise.all([a("POST", "copies", { body: { seed: "default" } }), b("POST", "copies", { body: { seed: "default", seedNumber: 4_000_000_000 } })]);
  assert.equal(made.status, 200);
  assert.equal(other.status, 200, JSON.stringify(other.json));
  const id = made.json.copyId;

  // 24 changes at once from both servers: none is lost.
  const done = await Promise.all(Array.from({ length: 24 }, (_, n) => (n % 2 ? a : b)("POST", `copies/${id}/actions/add`, { body: { input: { n } } })));
  assert.ok(done.every((r) => r.status === 200));
  const state = (await b("GET", `copies/${id}/state`)).json;
  assert.deepEqual(state.data.list.toSorted((x, y) => x - y), Array.from({ length: 24 }, (_, n) => n));
  assert.equal(JSON.stringify(state.start), '{"list":[],"z first":1,"a":null}', "the start is kept exactly");
  assert.deepEqual((await a("GET", `copies/${other.json.copyId}/state`)).json.data.list, [], "the other copy is untouched");

  assert.equal((await b("POST", `copies/${id}/reset`)).status, 200);
  assert.deepEqual((await a("GET", `copies/${id}/state`)).json.data.list, []);
  assert.equal((await a("DELETE", `copies/${id}`)).status, 200);
  assert.equal((await b("GET", `copies/${id}/state`)).status, 404);

  // A ticket works once, whichever server gets it.
  const ticket = await makeTicket(SECRET, { app: "app_1", nonce: "n-shared", exp: Date.now() + 60_000 });
  const withTicket = { headers: { "x-furrow-secret": "", "x-furrow-ticket": ticket }, body: { seed: "default" } };
  assert.equal((await a("POST", "copies", withTicket)).status, 200);
  const again = await b("POST", "copies", withTicket);
  assert.equal(again.status, 401);
  assert.equal(again.json.error, "This ticket was already used.");
  await db.close();
});

test("on Vercel without a shared store, the app says what to do instead of losing copies", async () => {
  process.env.VERCEL = "1";
  try {
    const res = await serverOf()("GET", "info");
    assert.equal(res.status, 500);
    assert.match(res.json.error, /runs on Vercel.*postgresStore/);
    assert.equal((await serverOf(memoryStore())("GET", "info")).status, 200, "a store you pass is used as is");
    process.env.VERCEL_ENV = "development"; // `vercel env pull` writes these on your own computer
    assert.equal((await serverOf()("GET", "info")).status, 200);
  } finally {
    delete process.env.VERCEL;
    delete process.env.VERCEL_ENV;
  }
});

test("an app that uses require gets the same package", async () => {
  const { createRequire } = await import("node:module");
  const cjs = createRequire(import.meta.url)("../dist/cjs/index.js");
  // A world made with one build and served by the other still refuses politely.
  const mixed = defineWorld({ ...world, actions: [{ name: "no", description: "No", input: { type: "object", properties: {} }, run: () => { throw new cjs.ActionError("Not today."); } }] });
  assert.deepEqual(cjs.runAction(mixed, {}, "no", {}), { ok: false, error: "Not today." });
  const s = serverOf(memoryStore(), mixed);
  const { json } = await s("POST", "copies", { body: { seed: "default" } });
  assert.deepEqual(await s("POST", `copies/${json.copyId}/actions/no`, { body: { input: {} } }), { status: 400, json: { error: "Not today." } });
});
