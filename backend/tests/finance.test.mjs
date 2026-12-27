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
const [boss, s1, s2, buyer, order, p1, p2] = Array.from({ length: 7 }, id);
const token = (u, role = "user") => jwt.sign({ id: String(u), role }, "test-only");
const A = token(boss, "admin"), S1 = token(s1), S2 = token(s2), B = token(buyer);
const call = async (method, path, t, body) => {
  const r = await fetch(`http://127.0.0.1:5079/api/finance${path}`, { method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` }, body: body && JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
const confirmCash = (o, s, t = A) => call("POST", `/admin/commissions/${o}/${s}/confirm-cash`, t);
const move = (p, status, extra = {}) => call("PATCH", `/admin/payouts/${p}`, A, { status, ...extra });
const totals = async (t) => (await call("GET", "/me", t)).body.totals;

before(async () => {
  await mongoose.connect(MONGO); db = mongoose.connection.db; await db.dropDatabase();
  await db.collection("commissions").createIndex({ order: 1, seller: 1 }, { unique: true });
  await db.collection("users").insertMany([[boss, "admin"], [s1, "user", "approved"], [s2, "user", "approved"], [buyer, "user"]].map(([_id, role, sellerStatus]) => ({ _id, name: String(_id), email: `${_id}@t.io`, role, sellerStatus })));
  await db.collection("orders").insertOne({ _id: order, user: buyer, status: "Delivered", paymentMethod: "cod", totalAmount: 20200, sellers: [], createdAt: new Date(), items: [{ product: p1, seller: s1, name: "A", price: 5000, quantity: 2 }, { product: p2, seller: s2, name: "B", price: 10000, quantity: 1 }] });
  server = spawn(process.execPath, ["dist/server.js"], { env: { ...process.env, PORT: "5079", MONGO_URI: MONGO, JWT_SECRET: "test-only", NODE_ENV: "test" }, stdio: ["ignore", "pipe", "inherit"] });
  await new Promise((res) => server.stdout.on("data", (d) => String(d).includes("MongoDB connected") && res()));
});
after(async () => { server?.kill(); await mongoose.disconnect(); });

test("commission per seller with its own rate, fixed once recorded", async () => {
  assert.equal((await call("PUT", `/admin/sellers/${s2}/rate`, S1, { rate: 0 })).status, 403);
  await db.collection("settings").insertOne({ _id: "platform", rateBps: 1000, sellerRates: { [String(s2)]: 2000 }, minPayout: 0, maxPayout: 0, clearanceDays: 0 });
  await totals(S1); await totals(S2);
  assert.equal((await totals(S1)).available, 0);
  for (const s of [s1, s2]) assert.equal((await confirmCash(order, s)).status, 200);
  assert.deepEqual([(await totals(S1)).net, (await totals(S2)).net], [900000, 800000]);
  await call("PUT", "/admin/settings", A, { rate: 50 });
  assert.equal((await totals(S1)).commission, 100000);
  assert.equal(await db.collection("commissions").countDocuments(), 2);
  assert.equal((await call("GET", "/me", B)).status, 403);
  assert.equal((await call("GET", "/admin", S1)).status, 403);
});

test("refunds hold and then reduce only that seller", async () => {
  const refund = { _id: id(), order, user: buyer, status: "Requested", items: [{ product: p1, price: 5000, quantity: 1 }] };
  await db.collection("refunds").insertOne(refund);
  assert.equal((await totals(S1)).available, 450000);
  await db.collection("refunds").updateOne({ _id: refund._id }, { $set: { status: "Refunded" } });
  const t = await totals(S1);
  assert.deepEqual([t.refunded, t.commission, t.available], [500000, 50000, 450000]);
  assert.equal((await totals(S2)).available, 800000);
});

test("account masking, commission list and notifications", async () => {
  assert.equal((await call("PUT", "/account", S1, { provider: "Bank", title: "S One", number: "12" })).status, 400);
  assert.equal((await call("PUT", "/account", S1, { provider: "Bank", title: "S One", number: "PK00TEST00001234" })).status, 200);
  assert.equal((await call("GET", "/me", S1)).body.account.number, "•••• 1234");
  assert.equal((await call("GET", "/admin/commissions", S1)).status, 403);
  assert.equal((await call("GET", "/admin/commissions?page=1", A)).body.total, 2);
  assert.equal((await call("GET", "/admin/commissions?from=2999-01-01", A)).body.total, 0);
});

test("payout validation, duplicates and manual processing", async () => {
  assert.equal((await call("POST", "/payouts", S1, { amount: 4500.01 })).status, 409);
  assert.equal((await call("POST", "/payouts", S1, { amount: -5 })).status, 400);
  const both = await Promise.all([1, 2].map(() => call("POST", "/payouts", S1, { amount: 4000 })));
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 409]);
  const made = both.find((r) => r.status === 201).body;
  const p = made._id;
  assert.equal(made.account.number, "•••• 1234");
  const notes = await (await fetch("http://127.0.0.1:5079/api/refunds/notifications", { headers: { Authorization: `Bearer ${A}` } })).json();
  assert.ok(notes.some((n) => n.kind === "payout"));
  assert.equal((await move(p, "Paid", { method: "Cash", reference: "TX-1" })).status, 409);
  await move(p, "Approved");
  assert.equal((await totals(S1)).paid, 0);
  await move(p, "Processing");
  assert.equal((await move(p, "Paid")).status, 400);
  assert.equal((await move(p, "Paid", { method: "Cash", reference: "TX-1" })).status, 200);
  assert.equal((await move(p, "Processing")).status, 409);
  const t = await totals(S1);
  assert.deepEqual([t.paid, t.available], [400000, 50000]);
  const q = (await call("POST", "/payouts", S2, { amount: 100 })).body._id;
  assert.equal((await move(q, "Rejected")).status, 400);
  assert.equal((await move(q, "Rejected", { note: "details missing" })).status, 200);
  assert.equal((await totals(S2)).available, 800000);
});

test("balance buckets reconcile and date filters use Pakistan days", async () => {
  const t = await totals(S1);
  assert.equal(t.net, t.available + t.held + t.requested + t.approved + t.paid);
  assert.equal(t.outstanding, t.net - t.paid);
  const day = new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
  const res = await call("GET", `/admin/commissions?from=${day}&to=${day}&page=99`, A);
  assert.ok(res.body.items.length && res.body.page === res.body.pages && res.body.items[0].sellerId);
});

test("COD confirmation, clearance period, refund hold and payout eligibility", async () => {
  const s3 = id(), product = id(), cod = id(), online = id(), S3 = token(s3), day = 86400000;
  await db.collection("users").insertOne({ _id: s3, name: "s3", email: "s3@t.io", role: "user", sellerStatus: "approved" });
  const make = (_id, paymentMethod, extra = {}) => ({ _id, user: buyer, status: "Delivered", paymentMethod, totalAmount: 1000, sellers: [], createdAt: new Date(), statusHistory: [{ status: "Delivered", at: new Date() }], items: [{ product, seller: s3, name: "C", price: 1000, quantity: 1 }], ...extra });
  assert.equal((await call("PUT", "/admin/settings", A, { rate: 10, clearanceDays: 7 })).status, 200);
  await db.collection("orders").insertMany([make(cod, "cod"), make(online, "safepay", { paymentStatus: "paid" })]);
  assert.equal((await call("PUT", "/admin/settings", A, { rate: 10, clearanceDays: 1.5 })).status, 400);
  let t = await totals(S3);
  assert.deepEqual([t.available, t.cashPending, t.clearing], [0, 90000, 90000]);
  assert.equal((await call("POST", "/payouts", S3, { amount: 1 })).status, 409);
  assert.equal((await confirmCash(cod, s3, S3)).status, 403);
  assert.equal((await confirmCash(online, s3)).status, 409);
  const both = await Promise.all([confirmCash(cod, s3), confirmCash(cod, s3)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  t = await totals(S3);
  assert.deepEqual([t.available, t.cashPending, t.clearing], [0, 0, 180000]);
  const past = new Date(Date.now() - 8 * day);
  await db.collection("orders").updateMany({ _id: { $in: [cod, online] } }, { $set: { statusHistory: [{ status: "Delivered", at: past }] } });
  assert.equal((await totals(S3)).available, 180000);
  assert.equal((await totals(S3)).available, 180000);
  await db.collection("refunds").insertOne({ _id: id(), refundId: "RF-T3", order: online, user: buyer, status: "Requested", items: [{ product, price: 1000, quantity: 1 }] });
  t = await totals(S3);
  assert.deepEqual([t.available, t.held], [90000, 90000]);
  const listed = (await call("GET", "/me", S3)).body.rows;
  assert.deepEqual(listed.map((r) => r.stage).sort(), ["On refund hold", "Released"]);
  assert.equal((await call("POST", "/payouts", S3, { amount: 900.01 })).status, 409);
  assert.equal((await call("POST", "/payouts", S3, { amount: 900 })).status, 201);
  t = await totals(S3);
  assert.equal(t.net, t.available + t.held + t.cashPending + t.clearing + t.requested + t.approved + t.paid);
});

test("historical records, clearance changes and the Paid check", async () => {
  const s4 = id(), product = id(), S4 = token(s4);
  await db.collection("users").insertOne({ _id: s4, name: "s4", email: "s4@t.io", role: "user", sellerStatus: "approved" });
  // Records written before the upgrade have no clearanceDays and their payouts no balanceChecked.
  const old = async (paymentMethod) => {
    const o = id();
    await db.collection("orders").insertOne({ _id: o, user: buyer, status: "Delivered", paymentMethod, paymentStatus: "paid", sellers: [], createdAt: new Date(), statusHistory: [{ status: "Delivered", at: new Date() }], items: [{ product, seller: s4, name: "D", price: 1000, quantity: 1 }] });
    await db.collection("commissions").insertOne({ order: o, seller: s4, rateBps: 1000, gross: 100000, createdAt: new Date() });
    return o;
  };
  const cod = await old("cod");
  await db.collection("payouts").insertOne({ payoutId: "PO-OLD", seller: s4, amount: 90000, status: "Paid", open: false, history: [], createdAt: new Date() });
  let t = await totals(S4);
  assert.deepEqual([t.available, t.cashPending, t.advanced], [0, 0, 90000]);
  await old("safepay");
  await call("PUT", "/admin/settings", A, { rate: 10, clearanceDays: 30 });
  t = await totals(S4);
  assert.deepEqual([t.available, t.clearing, t.cashPending], [0, 0, 90000]);
  assert.equal((await confirmCash(cod, s1)).status, 404);
  assert.equal((await confirmCash(cod, s4)).status, 200);
  t = await totals(S4);
  assert.deepEqual([t.available, t.advanced], [90000, 0]);
  const made = await call("POST", "/payouts", S4, { amount: 900 });
  assert.equal(made.status, 201);
  for (const status of ["Approved", "Processing"]) assert.equal((await move(made.body._id, status)).status, 200);
  await db.collection("refunds").insertOne({ _id: id(), refundId: "RF-T4", order: cod, user: buyer, status: "Refunded", items: [{ product, price: 1000, quantity: 1 }] });
  const pay = { method: "Cash", reference: "TEST-REF-4" };
  assert.equal((await move(made.body._id, "Paid", pay)).status, 409);
});

test("concurrent refund and payout, liability recovery, single records", async () => {
  const s5 = id(), S5 = token(s5), pay = (n) => ({ method: "Cash", reference: `TEST-S5-${n}` });
  await db.collection("users").insertOne({ _id: s5, name: "s5", email: "s5@t.io", role: "user", sellerStatus: "approved" });
  await call("PUT", "/admin/settings", A, { rate: 10, clearanceDays: 0 });
  const earn = async () => {
    const o = id(), product = id();
    await db.collection("orders").insertOne({ _id: o, user: buyer, status: "Delivered", paymentMethod: "cod", totalAmount: 1000, sellers: [], createdAt: new Date(), statusHistory: [], items: [{ product, seller: s5, name: "E", price: 1000, quantity: 1 }] });
    return { o, product };
  };
  const refund = ({ o, product }) => call("POST", "/../refunds", B, { orderId: String(o), items: [{ product: String(product), quantity: 1 }], reason: "Damaged item" });
  const step = (r, status, extra = {}) => call("PATCH", `/../refunds/admin/${r}`, A, { status, ...extra });
  const first = await earn();
  await Promise.all(Array.from({ length: 5 }, () => totals(S5)));
  assert.equal(await db.collection("commissions").countDocuments({ seller: s5 }), 1);
  const stamp = (await db.collection("commissions").findOne({ seller: s5 })).updatedAt;
  await totals(S5);
  assert.deepEqual((await db.collection("commissions").findOne({ seller: s5 })).updatedAt, stamp);
  await confirmCash(first.o, s5);
  const asks = await Promise.all([1, 2].map(() => call("POST", "/payouts", S5, { amount: 900 })));
  assert.deepEqual(asks.map((r) => r.status).sort(), [201, 409]);
  const p = asks.find((r) => r.status === 201).body._id;
  await move(p, "Approved"); await move(p, "Processing");
  // Either order is safe: paid first leaves a liability, refund first blocks the payment.
  const [paidRes, asked] = await Promise.all([move(p, "Paid", pay(1)), refund(first)]);
  assert.equal(asked.status, 201);
  let t = await totals(S5);
  assert.ok(paidRes.status === 200 ? t.liability === 90000 : paidRes.status === 409 && t.paid === 0);
  const r = asked.body._id;
  await step(r, "Approved"); await step(r, "Processing");
  const done = await Promise.all([1, 2].map((n) => step(r, "Refunded", { method: "Cash", reference: `RFREF-${n}` })));
  assert.equal(done.filter((x) => x.status === 200).length, 1);
  if (paidRes.status !== 200) return assert.equal((await move(p, "Paid", pay(2))).status, 409);
  const twice = await move(p, "Paid", pay(3));
  assert.equal(twice.status, 409);
  const second = await earn(); await totals(S5); await confirmCash(second.o, s5);
  t = await totals(S5);
  assert.deepEqual([t.liability, t.available], [0, 0]);
  const third = await earn(); await totals(S5); await confirmCash(third.o, s5);
  t = await totals(S5);
  assert.deepEqual([t.liability, t.available, (await totals(S5)).available], [0, 90000, 90000]);
});

test("refund after a completed payout is owed once and repaid by later earnings", async () => {
  const s6 = id(), S6 = token(s6);
  await db.collection("users").insertOne({ _id: s6, name: "s6", email: "s6@t.io", role: "user", sellerStatus: "approved" });
  const earn = async () => {
    const o = id(), product = id();
    await db.collection("orders").insertOne({ _id: o, user: buyer, status: "Delivered", paymentMethod: "cod", sellers: [], createdAt: new Date(), statusHistory: [], items: [{ product, seller: s6, name: "F", price: 1000, quantity: 1 }] });
    await totals(S6); await confirmCash(o, s6);
    return { o, product };
  };
  const first = await earn();
  const p = (await call("POST", "/payouts", S6, { amount: 900 })).body._id;
  await move(p, "Approved"); await move(p, "Processing");
  assert.equal((await move(p, "Paid", { method: "Cash", reference: "TEST-S6-1" })).status, 200);
  await db.collection("refunds").insertOne({ _id: id(), refundId: "RF-T6", order: first.o, user: buyer, status: "Refunded", items: [{ product: first.product, price: 1000, quantity: 1 }] });
  assert.equal((await totals(S6)).liability, 90000);
  await earn();
  let t = await totals(S6);
  assert.deepEqual([t.liability, t.available], [0, 0]);
  await earn();
  t = await totals(S6);
  assert.deepEqual([t.liability, t.available], [0, 90000]);
});

test("the server itself creates the one-open-request indexes", async () => {
  for (const [collection, name] of [["payouts", "one_open_payout_per_seller"], ["refunds", "one_open_refund_per_order"]]) {
    const found = (await db.collection(collection).indexes()).find((i) => i.name === name);
    assert.ok(found?.unique, name);
  }
});
