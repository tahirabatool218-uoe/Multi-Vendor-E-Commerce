// Safepay payment tests. Safepay itself is a local stand-in that follows its
// documented shapes; this does NOT prove the real sandbox accepts the requests.
// Needs a throwaway MongoDB; the database is DROPPED.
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
const PORT = 5057;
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
      SHIPPING_FEE_PER_SELLER: "99.5", FREE_SHIPPING_THRESHOLD: "0",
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

test("checkout session: server-side amount, right secret header, safe URL, owner only", async () => {
  assert.deepEqual((await call("GET", "/payments/config")).body, { safepay: true });
  const [a, b] = ctx.sellers;
  const before = await stockOf(b.product);
  const order = await place();
  assert.equal(order.paymentMethod, "safepay");
  assert.equal(order.paymentStatus, "pending");
  assert.equal(order.totalAmount, 499.75); // 3 x 100.25 + 2 x 99.5
  assert.deepEqual(order.sellers.map((s) => s.seller).sort(), [a.id, b.id].sort());
  assert.equal(await stockOf(b.product), before - 2);
  ctx.order = order._id;

  const path = `/payments/safepay/orders/${order._id}`;
  assert.equal((await call("POST", `${path}/session`)).status, 401);
  assert.equal((await call("POST", `${path}/session`, ctx.other)).status, 404);
  assert.equal((await verify(order._id, ctx.other)).status, 404);

  const { url, tracker } = await start(order._id);
  ctx.tracker = tracker;
  const session = seen.find((r) => r.url === "/order/payments/v3/");
  assert.equal(session.secret, "test_secret_key");
  assert.deepEqual(session.body, {
    merchant_api_key: "sec_test_public", intent: "CYBERSOURCE", mode: "payment", currency: "PKR",
    amount: 49975, include_fees: false, metadata: { source: "hosted", order_id: order._id }
  });
  assert.equal(url.origin + url.pathname, "https://sandbox.api.getsafepay.com/embedded/");
  assert.equal(url.searchParams.get("tbt"), "tbt+token==");
  assert.equal(url.searchParams.get("redirect_url"), `http://localhost:5173/payment/return/${order._id}`);
  assert.equal(url.searchParams.get("cancel_url"), `http://localhost:5173/payment/cancel/${order._id}`);
  assert.doesNotMatch(url.href, /test_secret_key/);
});

test("returning from checkout does not mark an order paid; unpaid orders are not fulfilled", async () => {
  assert.equal((await verify(ctx.order)).body.order.paymentStatus, "pending");
  const [a] = ctx.sellers;
  const mine = (await call("GET", `/seller/orders/${ctx.order}`, a.token)).body.order;
  assert.equal(mine.paymentStatus, "pending");
  assert.equal((await call("PATCH", `/seller/orders/${ctx.order}`, a.token, { status: "Processing" })).status, 400);
  assert.equal((await call("PUT", `/orders/${ctx.order}/status`, ctx.admin, { status: "Processing" })).status, 400);
});

test("webhook: bad signatures and unconfirmed payments change nothing", async () => {
  const event = succeeded(ctx.tracker);
  assert.equal((await hook(event, { secret: "wrong" })).status, 401);
  assert.equal((await hook(event, { signature: "" })).status, 401);
  const signed = crypto.createHmac("sha512", WEBHOOK_SECRET).update(JSON.stringify(event)).digest("hex");
  assert.equal((await hook(null, { signature: signed, text: JSON.stringify(succeeded("track_other")) })).status, 401);
  // Correctly signed, but Safepay's API does not yet report it as paid: retry later.
  assert.equal((await hook(event)).status, 503);
  assert.equal((await orderOf(ctx.order)).paymentStatus, "pending");
  assert.equal((await hook(succeeded("track_unknown"))).body.ignored, true);
  assert.equal((await hook(null, { text: "not json" })).status, 400);
  assert.equal((await fetch(`${BASE}/payments/safepay/webhook/typo`, { method: "POST", body: "{}" })).status, 404);
  const missingTracker = { token: "evt_no_tracker", type: "payment.succeeded", version: "2.0.0", data: {} };
  const missingResponse = await hook(missingTracker);
  assert.equal(missingResponse.status, 200);
  assert.equal(missingResponse.body.reason, "missing_tracker");
});

test("webhook acknowledges but does not apply a paid tracker with wrong amount or currency", async () => {
  const event = succeeded(ctx.tracker, "evt_webhook_mismatch");
  const total = trackers.get(ctx.tracker).purchase_totals.quote_amount;
  pay(ctx.tracker);
  total.amount = 100;
  const wrongAmount = await hook(event);
  assert.equal(wrongAmount.status, 200);
  assert.equal(wrongAmount.body.reason, "verification_mismatch");
  assert.equal((await orderOf(ctx.order)).paymentStatus, "pending");
  total.amount = 49975;
  total.currency = "USD";
  const wrongCurrency = await hook({ ...event, token: "evt_webhook_currency_mismatch" });
  assert.equal(wrongCurrency.status, 200);
  assert.equal(wrongCurrency.body.reason, "verification_mismatch");
  assert.equal((await orderOf(ctx.order)).paymentStatus, "pending");
  total.currency = "PKR";
  assert.equal((await verify(ctx.order)).body.order.paymentStatus, "paid");
});

test("success webhook pays the order once, however often it is delivered", async () => {
  const event = succeeded(ctx.tracker);
  const results = await Promise.all([hook(event), hook(event), hook(event, { pretty: true })]);
  assert.deepEqual(results.map((r) => r.status), [200, 200, 200]);
  const order = await orderOf(ctx.order);
  assert.equal(order.paymentStatus, "paid");
  assert.equal(order.status, "Pending");
  assert.ok(!order.refundRequired);
  assert.equal((await hook(event)).body.duplicate, true);
  assert.equal((await orderOf(ctx.order)).paidAt, order.paidAt);
  const [record, ...rest] = await records(ctx.order);
  assert.equal(rest.length, 0);
  assert.equal(record.status, "paid");
  assert.equal(record.needsRefund, false);
  assert.deepEqual(record.eventIds, [event.token]);
  // A stale failure afterwards cannot undo it.
  assert.equal((await hook(failed(ctx.tracker))).status, 200);
  assert.equal((await orderOf(ctx.order)).paymentStatus, "paid");
});

test("a verified charge for an order deleted before delivery is flagged for refund", async () => {
  const order = await place();
  const { tracker } = await start(order._id);
  pay(tracker);
  await mongoose.connection.collection("orders").deleteOne({ _id: new mongoose.Types.ObjectId(order._id) });
  const result = await hook(succeeded(tracker, "evt_orphaned_order"));
  assert.equal(result.status, 200);
  const [payment] = await records(order._id);
  assert.equal(payment.status, "paid");
  assert.equal(payment.needsRefund, true);
  assert.deepEqual(payment.eventIds, ["evt_orphaned_order"]);
});

test("a paid order cannot be paid again, cancelled by the buyer or deleted; sellers fulfil it", async () => {
  assert.equal((await call("POST", `/payments/safepay/orders/${ctx.order}/session`, ctx.buyer)).status, 409);
  const cancel = await call("POST", `/orders/${ctx.order}/cancel`, ctx.buyer);
  assert.equal(cancel.status, 400);
  assert.match(cancel.body.message, /already paid/);
  assert.equal((await call("DELETE", `/orders/${ctx.order}`, ctx.admin)).status, 409);
  for (const s of ctx.sellers) {
    for (const status of ["Processing", "Shipped", "Delivered"]) {
      assert.equal((await call("PATCH", `/seller/orders/${ctx.order}`, s.token, { status })).status, 200);
    }
  }
  assert.equal((await orderOf(ctx.order)).status, "Delivered");
});

test("failed payment is recorded and can be retried", async () => {
  const order = await place();
  const first = await start(order._id);
  assert.equal((await hook(failed(first.tracker))).status, 200);
  assert.equal((await orderOf(order._id)).paymentStatus, "failed");
  const second = await start(order._id);
  assert.notEqual(second.tracker, first.tracker);
  assert.equal((await orderOf(order._id)).paymentStatus, "pending");
  // A late failure from the first attempt does not mark the new one failed.
  assert.equal((await hook(failed(first.tracker, "evt_late"))).status, 200);
  assert.equal((await orderOf(order._id)).paymentStatus, "pending");
  // Verified on return, without any webhook.
  pay(second.tracker);
  assert.equal((await verify(order._id)).body.order.paymentStatus, "paid");
  assert.equal((await hook(succeeded(second.tracker))).status, 200);
  ctx.twice = { order: order._id, first: first.tracker };
});

test("a second successful charge for one order is flagged for refund", async () => {
  pay(ctx.twice.first);
  assert.equal((await hook(succeeded(ctx.twice.first))).status, 200);
  assert.equal((await orderOf(ctx.twice.order)).refundRequired, true);
  const flags = (await records(ctx.twice.order)).map((r) => r.needsRefund).sort();
  assert.deepEqual(flags, [false, true]);
});

test("cancelling an unpaid order restocks; money arriving afterwards is flagged, not applied", async () => {
  const [a] = ctx.sellers;
  const before = await stockOf(a.product);
  const order = await place();
  const { tracker } = await start(order._id);
  assert.equal((await call("POST", `/orders/${order._id}/cancel`, ctx.buyer)).status, 200);
  assert.equal(await stockOf(a.product), before);
  assert.equal((await call("POST", `/payments/safepay/orders/${order._id}/session`, ctx.buyer)).status, 409);
  pay(tracker);
  assert.equal((await hook(succeeded(tracker))).status, 200);
  const late = await orderOf(order._id);
  assert.equal(late.status, "Cancelled");
  assert.equal(late.refundRequired, true);
  assert.equal(await stockOf(a.product), before);
});

test("cancel checks Safepay first, in case the payment already went through", async () => {
  const order = await place();
  pay((await start(order._id)).tracker);
  assert.equal((await call("POST", `/orders/${order._id}/cancel`, ctx.buyer)).status, 400);
  const paid = await orderOf(order._id);
  assert.equal(paid.paymentStatus, "paid");
  assert.equal(paid.status, "Pending");
});

test("when Safepay is down no second charge is started and the order is kept", async () => {
  const order = await place();
  const path = `/payments/safepay/orders/${order._id}/session`;
  down = true;
  assert.equal((await call("POST", path, ctx.buyer)).status, 502);
  down = false;
  await start(order._id);
  down = true;
  assert.equal((await call("POST", path, ctx.buyer)).status, 502);
  assert.equal((await verify(order._id)).body.checked, false);
  down = false;
  assert.equal((await records(order._id)).length, 1);
  assert.equal((await orderOf(order._id)).paymentStatus, "pending");
});

const dataSigned = (event) =>
  crypto.createHmac("sha512", WEBHOOK_SECRET).update(JSON.stringify(event.data)).digest("hex");

test("data-only signatures (official Node SDK scheme) work, and the unsigned type is not trusted", async () => {
  const order = await place();
  const { tracker } = await start(order._id);
  const failure = failed(tracker);
  assert.equal((await hook(failure, { signature: dataSigned(failure) })).status, 200);
  assert.equal((await orderOf(order._id)).paymentStatus, "failed");
  // Relabelled as a success, it is still not confirmed by Safepay's API.
  const relabelled = { ...failure, type: "payment.succeeded", token: "evt_relabelled" };
  assert.equal((await hook(relabelled, { signature: dataSigned(failure) })).status, 503);
  // Tampered data is rejected.
  const tampered = { ...failure, data: { ...failure.data, message: "changed" } };
  assert.equal((await hook(tampered, { signature: dataSigned(failure) })).status, 401);

  const success = succeeded(tracker);
  pay(tracker);
  // A success relabelled as a failure still ends as paid.
  const flipped = { ...success, type: "payment.failed", token: "evt_flipped" };
  assert.equal((await hook(flipped, { signature: dataSigned(success) })).status, 200);
  assert.equal((await orderOf(order._id)).paymentStatus, "paid");
});

test("startup stops on a half-configured Safepay", async () => {
  const child = spawn(process.execPath, ["dist/server.js"], {
    env: { ...process.env, PORT: "5059", MONGO_URI: MONGO, JWT_SECRET: "test-only", SAFEPAY_API_KEY: "sec_x", SAFEPAY_SECRET_KEY: "" },
    stdio: ["ignore", "ignore", "pipe"]
  });
  let log = "";
  child.stderr.on("data", (d) => (log += d));
  const timer = setTimeout(() => child.kill(), 10000);
  const code = await new Promise((resolve) => child.on("close", resolve));
  clearTimeout(timer);
  assert.equal(code, 1);
  assert.match(log, /SAFEPAY_SECRET_KEY is missing/);
});

test("cash on delivery is unchanged", async () => {
  const order = await place("cod");
  assert.equal(order.paymentMethod, "cod");
  assert.equal(order.paymentStatus, undefined);
  assert.equal((await call("POST", `/payments/safepay/orders/${order._id}/session`, ctx.buyer)).status, 404);
  assert.equal((await call("PUT", `/orders/${order._id}/status`, ctx.admin, { status: "Processing" })).status, 200);
  assert.equal((await call("DELETE", `/orders/${order._id}`, ctx.admin)).status, 200);
});

test("without Safepay keys only cash on delivery is offered", async () => {
  const other = spawn(process.execPath, ["dist/server.js"], {
    env: {
      ...process.env, PORT: "5058", MONGO_URI: MONGO, JWT_SECRET: "test-only",
      SAFEPAY_API_KEY: "your_safepay_public_api_key", SAFEPAY_SECRET_KEY: "", SAFEPAY_WEBHOOK_SECRET: ""
    },
    stdio: ["ignore", "pipe", "ignore"]
  });
  try {
    await new Promise((resolve) => other.stdout.on("data", (d) => String(d).includes("MongoDB connected") && resolve()));
    const url = "http://127.0.0.1:5058/api";
    assert.deepEqual(await (await fetch(`${url}/payments/config`)).json(), { safepay: false });
    const order = await fetch(`${url}/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ctx.buyer}` },
      body: JSON.stringify({ shipping: address, paymentMethod: "safepay" })
    });
    assert.equal(order.status, 400);
    assert.equal((await fetch(`${url}/payments/safepay/webhook`, { method: "POST", body: "{}" })).status, 503);
  } finally {
    other.kill();
  }
});
