// TEST_MONGO_URI=mongodb://127.0.0.1:27017/shop_test (database is DROPPED)
import { spawn } from "node:child_process";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";

const MONGO = process.env.TEST_MONGO_URI;
if (!MONGO || !/test/i.test(new URL(MONGO).pathname)) throw new Error("Set TEST_MONGO_URI to a test database");
let server, db;
const id = () => new mongoose.Types.ObjectId();
const [buyer, other, boss, p1, p2, cod, paid, unverified] = Array.from({ length: 8 }, id);
const token = (u, role) => jwt.sign({ id: String(u), role }, "test-only");
const B = token(buyer, "user"), O = token(other, "user"), A = token(boss, "admin");
const call = async (method, path, t, body) => {
  const r = await fetch(`http://127.0.0.1:5078/api/refunds${path}`, { method, headers: { "Content-Type": "application/json", ...(t && { Authorization: `Bearer ${t}` }) }, body: body && JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
const ask = (orderId, items, t = B) => call("POST", "", t, { orderId, items, reason: "Damaged item" });
const move = (r, status, extra = {}) => call("PATCH", `/admin/${r}`, A, { status, ...extra });

before(async () => {
  await mongoose.connect(MONGO); db = mongoose.connection.db; await db.dropDatabase();
  await db.collection("users").insertMany([[buyer, "Buyer", "user"], [other, "Other", "user"], [boss, "Boss", "admin"]].map(([_id, name, role]) => ({ _id, name, role, email: `${name}@t.io`, password: "x" })));
  await db.collection("refunds").createIndex({ gatewayReference: 1 }, { unique: true, partialFilterExpression: { gatewayReference: { $type: "string" } } });
  const order = (_id, extra) => ({ _id, user: buyer, status: "Delivered", paymentMethod: "cod", totalAmount: 400, shippingAddress: "x", createdAt: new Date(), items: [{ product: p1, name: "A", price: 100, quantity: 2 }, { product: p2, name: "B", price: 100, quantity: 1 }], ...extra });
  await db.collection("orders").insertMany([order(cod), order(paid, { paymentMethod: "safepay", paymentStatus: "paid" }), order(unverified, { paymentMethod: "safepay", paymentStatus: "paid" })]);
  await db.collection("payments").insertOne({ order: paid, user: buyer, tracker: "t1", amount: 40000, currency: "PKR", status: "paid", needsRefund: false });
  server = spawn(process.execPath, ["dist/server.js"], { env: { ...process.env, PORT: "5078", MONGO_URI: MONGO, JWT_SECRET: "test-only", NODE_ENV: "test" }, stdio: ["ignore", "pipe", "inherit"] });
  await new Promise((res) => server.stdout.on("data", (d) => String(d).includes("MongoDB connected") && res()));
  await new Promise((res) => setTimeout(res, 1500));
});
after(async () => { server?.kill(); await mongoose.disconnect(); });

test("validation, authorization, duplicates", async () => {
  const one = [{ product: String(p1), quantity: 1 }];
  assert.equal((await ask(cod, one, null)).status, 401);
  assert.equal((await ask(cod, one, O)).status, 404);
  assert.equal((await ask(cod, [{ product: String(p1), quantity: 3 }])).status, 400);
  assert.equal((await ask(cod, [...one, ...one])).status, 400);
  const both = await Promise.all([ask(cod, one), ask(cod, one)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 409]);
  assert.equal((await call("GET", "/admin", B)).status, 403);
  assert.equal((await call("GET", "", O)).body.total, 0);
  assert.equal((await call("GET", "/admin?q=buyer", A)).body.total, 1);
  assert.equal((await call("GET", `/admin?q=${cod}&status=Requested`, A)).body.total, 1);
});

test("partial refunds, transitions, failure and retry", async () => {
  const first = (await call("GET", "", B)).body.items[0];
  assert.equal(first.amount, 100);
  assert.equal((await move(first._id, "Refunded", { reference: "REF-1", method: "Cash" })).status, 409);
  for (const s of ["Under Review", "Approved", "Processing"]) assert.equal((await move(first._id, s)).status, 200);
  assert.equal((await move(first._id, "Failed")).status, 400);
  assert.equal((await move(first._id, "Failed", { note: "bank declined" })).status, 200);
  assert.equal((await move(first._id, "Processing")).status, 200);
  assert.equal((await move(first._id, "Refunded")).status, 400);
  assert.equal((await move(first._id, "Refunded", { reference: "REF-1" })).status, 400);
  assert.equal((await move(first._id, "Refunded", { reference: "REF-1", method: "Cash" })).status, 200);
  assert.equal((await move(first._id, "Processing")).status, 409);
  assert.equal((await db.collection("orders").findOne({ _id: cod })).refundedAmount, 100);
  const rest = await ask(cod, [{ product: String(p1), quantity: 1 }, { product: String(p2), quantity: 1 }]);
  assert.equal(rest.body.amount, 200);
  assert.equal((await move(rest.body._id, "Rejected")).status, 400);
  assert.equal((await move(rest.body._id, "Rejected", { note: "used" })).status, 200);
});

test("stats and notifications", async () => {
  assert.equal((await call("GET", "/admin/stats", B)).status, 403);
  const stats = (await call("GET", "/admin/stats", A)).body;
  assert.deepEqual([stats.Refunded, stats.Rejected], [1, 1]);
  assert.ok((await call("GET", "/notifications", B)).body.some((e) => e.status === "Refunded"));
  assert.ok((await call("GET", "/notifications", A)).body.every((e) => e.status === "Requested"));
  assert.equal((await call("GET", "/notifications", O)).body.length, 0);
});

test("Safepay: full refund includes shipping and needs a verified payment", async () => {
  const all = [{ product: String(p1), quantity: 2 }, { product: String(p2), quantity: 1 }];
  for (const [order, expected] of [[paid, 200], [unverified, 409]]) {
    const r = (await ask(order, all)).body;
    assert.equal(r.amount, 400);
    await move(r._id, "Approved");
    assert.equal((await move(r._id, "Processing")).status, expected);
    if (expected === 200) assert.equal((await move(r._id, "Refunded", { reference: "REF-1", method: "Cash" })).status, 409);
  }
});
