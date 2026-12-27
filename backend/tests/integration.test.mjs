// End-to-end Customer -> Seller -> Admin checks. Same Safepay stand-in as payment.test.mjs.
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import http from "node:http";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

const MONGO = process.env.TEST_MONGO_URI;
if (!MONGO || !/test/i.test(new URL(MONGO).pathname)) {
  throw new Error("Set TEST_MONGO_URI to a database whose name contains 'test' (it is dropped).");
}
const PORT = 5056;
const BASE = `http://127.0.0.1:${PORT}/api`;
const WEBHOOK_SECRET = "test-webhook-secret";

// ---- stand-in Safepay ----
const trackers = new Map();
const seen = [];
let down = false;
let count = 0;
const mock = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (d) => (raw += d));
  req.on("end", () => {
    const body = raw ? JSON.parse(raw) : undefined;
    seen.push({ method: req.method, url: req.url, secret: req.headers["x-sfpy-merchant-secret"], body });
    const send = (code, data) => {
      res.writeHead(code, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };
    if (down) return send(500, { status: { errors: ["down"] } });
    if (req.url === "/order/payments/v3/") {
      const token = `track_${++count}`;
      trackers.set(token, { token, state: "TRACKER_STARTED", purchase_totals: { quote_amount: { amount: body.amount, currency: body.currency } } });
      return send(201, { data: { tracker: trackers.get(token) } });
    }
    if (req.url === "/client/passport/v1/token") return send(200, { data: "tbt+token==" });
    const found = trackers.get(req.url.split("/").pop());
    return found ? send(200, { data: { tracker: found } }) : send(404, { status: { errors: ["not found"] } });
  });
});
const pay = (token) => (trackers.get(token).state = "TRACKER_ENDED");

// ---- helpers ----
let server;
const call = async (method, path, token, body) => {
  const res = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: res.status, body: await res.json() };
};
const hook = async (event, { secret = WEBHOOK_SECRET, signature, text, pretty } = {}) => {
  const raw = text ?? JSON.stringify(event, null, pretty ? 2 : 0);
  const res = await fetch(`${BASE}/payments/safepay/webhook`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-SFPY-SIGNATURE": signature ?? crypto.createHmac("sha512", secret).update(raw).digest("hex")
    },
    body: raw
  });
  return { status: res.status, body: await res.json() };
};
const succeeded = (tracker, id = `evt_${tracker}`) => ({ token: id, type: "payment.succeeded", version: "2.0.0", data: { tracker, state: "TRACKER_ENDED" } });
const failed = (tracker, id = `evt_fail_${tracker}`) => ({ token: id, type: "payment.failed", version: "2.0.0", data: { tracker, message: "Card declined" } });

const address = { fullName: "Test Buyer", phone: "0300 1234567", address: "12 Sample Street", city: "Lahore", postalCode: "54000" };
const ctx = { sellers: [] };
const register = async (name, email) => (await call("POST", "/auth/register", null, { name, email, password: "secret123" })).body;
const stockOf = async (id) => (await call("GET", `/products/${id}`)).body.product.stock;
const orderOf = async (id) => (await call("GET", `/orders/${id}`, ctx.buyer)).body.order;
const records = (order) => mongoose.connection.collection("payments").find({ order: new mongoose.Types.ObjectId(order) }).toArray();
const place = async (paymentMethod = "safepay") => {
  await call("DELETE", "/cart", ctx.buyer);
  for (const [i, s] of ctx.sellers.entries()) {
    assert.equal((await call("POST", "/cart", ctx.buyer, { productId: s.product, quantity: i + 1 })).status, 200);
  }
  const res = await call("POST", "/orders", ctx.buyer, { shipping: address, paymentMethod });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.order;
};
const start = async (order) => {
  const res = await call("POST", `/payments/safepay/orders/${order}/session`, ctx.buyer);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return { url: new URL(res.body.url), tracker: new URL(res.body.url).searchParams.get("tracker") };
};
const verify = (order, token = ctx.buyer) => call("POST", `/payments/safepay/orders/${order}/verify`, token);

before(async () => {
  await new Promise((r) => mock.listen(0, "127.0.0.1", r));
  await mongoose.connect(MONGO);
  await mongoose.connection.dropDatabase();
  server = spawn(process.execPath, ["--import", "./tests/mock-safepay-preload.mjs", "dist/server.js"], {
    env: {
      ...process.env, PORT: String(PORT), MONGO_URI: MONGO, JWT_SECRET: "test-only", JWT_EXPIRES_IN: "1h",
      SHIPPING_FEE_PER_SELLER: "0", FREE_SHIPPING_THRESHOLD: "0",
      SAFEPAY_ENVIRONMENT: "sandbox", SAFEPAY_API_KEY: "sec_test_public", SAFEPAY_SECRET_KEY: "test_secret_key",
      SAFEPAY_WEBHOOK_SECRET: WEBHOOK_SECRET, SAFEPAY_CURRENCY: "PKR", CLIENT_URL: "http://localhost:5173",
      MOCK_SAFEPAY_URL: `http://127.0.0.1:${mock.address().port}`
    },
    stdio: ["ignore", "pipe", "pipe"]
  });
  server.stderr.on("data", (d) => { if (process.env.SHOW_SERVER_LOG) process.stderr.write(d); });
  await new Promise((resolve) => server.stdout.on("data", (d) => String(d).includes("MongoDB connected") && resolve()));
  await new Promise((r) => setTimeout(r, 1000));

  await register("Boss", "boss@example.com");
  await mongoose.connection.collection("users").updateOne({ email: "boss@example.com" }, { $set: { role: "admin" } });
  ctx.admin = (await call("POST", "/auth/login", null, { email: "boss@example.com", password: "secret123" })).body.token;
  await call("POST", "/categories", ctx.admin, { name: "c" });
  for (const n of ["a", "b"]) {
    const r = await register(`seller ${n}`, `${n}@example.com`);
    await call("POST", "/seller/apply", r.token, { storeName: `Store ${n}` });
    await call("PATCH", `/admin/sellers/${r.user.id}`, ctx.admin, { status: "approved" });
    const p = await call("POST", "/products", r.token, { name: n, description: "d", price: 100.25, category: "c", stock: 100 });
    ctx.sellers.push({ token: r.token, id: r.user.id, product: p.body.product._id });
  }
  ctx.buyer = (await register("buyer", "buyer@example.com")).token;
  ctx.other = (await register("other", "other@example.com")).token;
});
after(async () => {
  server?.kill();
  mock.close();
  await mongoose.disconnect();
});

const oid = (id) => new mongoose.Types.ObjectId(id);
const col = (name) => mongoose.connection.collection(name);
const me = async (s) => (await call("GET", "/finance/me", s.token)).body;
const fulfil = async (s, order) => {
  for (const status of ["Processing", "Shipped", "Delivered"]) {
    assert.equal((await call("PATCH", `/seller/orders/${order}`, s.token, { status })).status, 200);
  }
};

test("one checkout makes one order with a part per seller, and sellers only see their own", async () => {
  const [a, b] = ctx.sellers;
  const order = await place("cod"); // 1 x a, 2 x b
  ctx.multi = order._id;
  assert.equal(order.totalAmount, 300.75);
  assert.deepEqual(order.sellers.map((s) => s.subtotal).sort((x, y) => x - y), [100.25, 200.5]);
  for (const [s, other] of [[a, b], [b, a]]) {
    const view = (await call("GET", `/seller/orders/${order._id}`, s.token)).body.order;
    assert.deepEqual(view.items.map((i) => i.product), [s.product]);
    assert.ok(!JSON.stringify(view).includes(other.product));
    assert.equal((await call("GET", "/finance/admin", s.token)).status, 403);
    assert.equal((await call("GET", "/admin/orders", s.token)).status, 403);
    assert.equal((await call("GET", `/orders/${order._id}`, s.token)).status, 403);
    assert.equal((await call("PUT", `/products/${other.product}`, s.token, { price: 1 })).status, 404);
  }
  assert.equal((await call("GET", `/orders/${order._id}`, ctx.other)).status, 403);
  assert.equal((await call("GET", "/seller/orders", ctx.buyer)).status, 403);
});

test("the clearance period starts when a seller delivers their own parcel, not when a dashboard is next opened", async () => {
  const [a] = ctx.sellers;
  await fulfil(a, ctx.multi); // seller b has not shipped, so the order is not Delivered
  const record = await col("commissions").findOne({ order: oid(ctx.multi), seller: oid(a.id) });
  assert.ok(record, "no earning was recorded at delivery");
  assert.equal(record.clearanceDays, 7);
  assert.equal(await col("commissions").countDocuments({ order: oid(ctx.multi) }), 1);
});

test("an order whose COD cash was confirmed cannot be deleted", async () => {
  const [a, b] = ctx.sellers;
  await fulfil(b, ctx.multi);
  assert.equal((await call("POST", `/finance/admin/commissions/${ctx.multi}/${a.id}/confirm-cash`, ctx.admin)).status, 200);
  assert.equal((await call("POST", `/finance/admin/commissions/${ctx.multi}/${a.id}/confirm-cash`, ctx.admin)).status, 409);
  const net = (await me(a)).totals.net;
  assert.equal((await call("DELETE", `/orders/${ctx.multi}`, ctx.admin)).status, 409);
  assert.equal((await me(a)).totals.net, net);
});

const refundAll = async (order, reference) => {
  const items = (await call("GET", "/refunds/eligible", ctx.buyer)).body.orders.find((o) => o._id === order).items;
  const made = await call("POST", "/refunds", ctx.buyer, { orderId: order, reason: "Cancelled order", items: items.map((i) => ({ product: i.product, quantity: i.quantity })) });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  const step = (body) => call("PATCH", `/refunds/admin/${made.body._id}`, ctx.admin, body);
  assert.equal((await step({ status: "Approved" })).status, 200);
  const processing = await step({ status: "Processing" });
  assert.equal(processing.status, 200, JSON.stringify(processing.body));
  assert.equal((await step({ status: "Refunded", reference, method: "Safepay dashboard" })).status, 200);
};

test("money that arrives after a cancellation can actually be refunded", async () => {
  const order = await place();
  const { tracker } = await start(order._id);
  assert.equal((await call("POST", `/orders/${order._id}/cancel`, ctx.buyer)).status, 200);
  pay(tracker);
  assert.equal((await hook(succeeded(tracker))).status, 200);
  await refundAll(order._id, "REF-LATE-1");
  const done = await orderOf(order._id);
  assert.equal(done.refundedAmount, order.totalAmount);
  assert.equal(done.refundRequired, false);
});

test("a twice-charged order is refunded against the charge that settled it", async () => {
  const order = await place();
  const first = await start(order._id);
  const second = await start(order._id);
  pay(first.tracker); pay(second.tracker);
  await hook(succeeded(first.tracker)); await hook(succeeded(second.tracker));
  await call("PUT", `/orders/${order._id}/status`, ctx.admin, { status: "Delivered" });
  await refundAll(order._id, "REF-TWICE-1");
  const [refund] = await col("refunds").find({ order: oid(order._id) }).toArray();
  const used = await col("payments").findOne({ _id: refund.payment });
  assert.equal(used.tracker, first.tracker);
});
