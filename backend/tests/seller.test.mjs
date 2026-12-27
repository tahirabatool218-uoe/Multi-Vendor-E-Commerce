// API integration tests. Needs a throwaway MongoDB; the database is DROPPED.
//   npm run build && TEST_MONGO_URI=mongodb://127.0.0.1:27017/shop_test npm run test:api
import { spawn } from "node:child_process";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

const MONGO = process.env.TEST_MONGO_URI;
if (!MONGO || !/test/i.test(new URL(MONGO).pathname)) {
  throw new Error("Set TEST_MONGO_URI to a database whose name contains 'test' (it is dropped).");
}
const PORT = 5055;
const BASE = `http://127.0.0.1:${PORT}/api`;
let server;
const ctx = {};

const call = async (method, path, token, body) => {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: res.status, body: await res.json() };
};
const register = async (name, email) =>
  (await call("POST", "/auth/register", null, { name, email, password: "secret123" })).body;
const stockOf = async (id) => (await call("GET", `/products/${id}`)).body.product.stock;
const address = { fullName: "Test Buyer", phone: "0300 1234567", address: "12 Sample Street", city: "Lahore", postalCode: "54000" };
const fill = async (token, lines) => {
  await call("DELETE", "/cart", token);
  for (const [productId, quantity] of lines) {
    assert.equal((await call("POST", "/cart", token, { productId, quantity })).status, 200);
  }
};

before(async () => {
  await mongoose.connect(MONGO);
  await mongoose.connection.dropDatabase();
  server = spawn(process.execPath, ["dist/server.js"], {
    env: { ...process.env, PORT: String(PORT), MONGO_URI: MONGO, JWT_SECRET: "test-only", JWT_EXPIRES_IN: "1h", SHIPPING_FEE_PER_SELLER: "100", FREE_SHIPPING_THRESHOLD: "5000" },
    stdio: ["ignore", "pipe", "inherit"]
  });
  await new Promise((resolve) => server.stdout.on("data", (d) => String(d).includes("MongoDB connected") && resolve()));
  // Indexes are built in the background after connecting.
  await new Promise((r) => setTimeout(r, 1000));

});
after(async () => {
  server?.kill();
  await mongoose.disconnect();
});

test("seller approval, isolation and split fulfilment", async () => {
  const db = mongoose.connection.collection("users");
  await register("Boss", "boss@example.com");
  await db.updateOne({ email: "boss@example.com" }, { $set: { role: "admin" } });
  const boss = (await call("POST", "/auth/login", null, { email: "boss@example.com", password: "secret123" })).body.token;
  await call("POST", "/categories", boss, { name: "c" });
  const sellers = [];
  for (const n of ["a", "b"]) {
    const r = await register(n, `${n}@example.com`);
    assert.equal((await call("GET", "/seller/products", r.token)).status, 403);
    assert.equal((await call("POST", "/seller/apply", r.token, { storeName: `Store ${n}` })).status, 201);
    assert.equal((await call("PATCH", `/admin/sellers/${r.user.id}`, r.token, { status: "approved" })).status, 403);
    assert.equal((await call("PATCH", `/admin/sellers/${r.user.id}`, boss, { status: "approved" })).status, 200);
    const p = await call("POST", "/products", r.token, { name: n, description: "d", price: 100, category: "c", stock: 5 });
    assert.equal(p.status, 201);
    sellers.push({ token: r.token, id: r.user.id, product: p.body.product._id });
  }
  const [a, b] = sellers;
  assert.equal((await call("PUT", `/products/${b.product}`, a.token, { price: 1 })).status, 404);
  assert.equal((await call("DELETE", `/products/${b.product}`, a.token)).status, 404);

  const buyer = (await register("buyer", "buyer@example.com")).token;
  await fill(buyer, [[a.product, 1], [b.product, 2]]);
  const id = (await call("POST", "/orders", buyer, { shipping: address })).body.order._id;
  assert.equal(await stockOf(b.product), 3);
  const seen = (await call("GET", "/seller/orders", a.token)).body.items[0];
  assert.deepEqual(seen.items.map((i) => i.name), ["a"]);
  const parent = async () => (await call("GET", `/orders/${id}`, buyer)).body.order.status;
  const move = async (s, status) => (await call("PATCH", `/seller/orders/${id}`, s.token, { status })).status;
  assert.equal(await move(a, "Delivered"), 400);
  assert.equal(await move(a, "Processing"), 200);
  assert.equal(await move(a, "Shipped"), 200);
  assert.equal(await parent(), "Processing");
  assert.equal((await call("GET", "/seller/orders", b.token)).body.items[0].status, "Pending");
  assert.equal(await move(b, "Processing"), 200);
  assert.equal(await move(b, "Shipped"), 200);
  assert.equal(await parent(), "Shipped");
  assert.equal(await move(a, "Delivered"), 200);
  assert.equal(await parent(), "Shipped");
  assert.equal((await call("GET", "/seller/orders", a.token)).body.items[0].status, "Delivered");
  assert.equal((await call("GET", "/seller/stats", a.token)).body.orders, 1);
  await call("PATCH", `/admin/sellers/${a.id}`, boss, { status: "suspended" });
  assert.equal((await call("GET", "/seller/orders", a.token)).status, 403);
});

test("cancelling never restocks shipped goods; hidden products cannot be bought", async () => {
  const login = async (email) => (await call("POST", "/auth/login", null, { email, password: "secret123" })).body;
  const boss = (await login("boss@example.com")).token;
  const a = await login("a@example.com");
  const b = await login("b@example.com");
  await call("PATCH", `/admin/sellers/${a.user.id}`, boss, { status: "approved" });
  const make = async (s, name) => (await call("POST", "/products", s.token, { name, description: "d", price: 100, category: "c", stock: 5 })).body.product._id;
  const pa = await make(a, "shipped");
  const pb = await make(b, "waiting");
  const buyer = (await login("buyer@example.com")).token;
  const place = async () => {
    await fill(buyer, [[pa, 1], [pb, 1]]);
    const id = (await call("POST", "/orders", buyer, { shipping: address })).body.order._id;
    for (const status of ["Processing", "Shipped"]) await call("PATCH", `/seller/orders/${id}`, a.token, { status });
    return id;
  };
  const cancel = (id) => call("PUT", `/orders/${id}/status`, boss, { status: "Cancelled" });

  const id = await place();
  assert.equal((await cancel(id)).status, 200);
  assert.deepEqual([await stockOf(pa), await stockOf(pb)], [4, 5]);
  await cancel(id);
  await call("DELETE", `/orders/${id}`, boss);
  assert.deepEqual([await stockOf(pa), await stockOf(pb)], [4, 5]);

  const second = await place();
  await call("DELETE", `/orders/${second}`, boss);
  assert.deepEqual([await stockOf(pa), await stockOf(pb)], [3, 5]);

  const listed = async (pid) => (await call("GET", "/products")).body.products.some((p) => p._id === pid);
  await fill(buyer, [[pa, 1]]);
  await call("PATCH", `/admin/sellers/${a.user.id}`, boss, { status: "suspended" });
  assert.equal(await listed(pa), false);
  assert.equal((await call("GET", `/products/${pa}`)).status, 404);
  assert.equal((await call("POST", "/cart", buyer, { productId: pa, quantity: 1 })).status, 404);
  assert.equal((await call("POST", "/orders", buyer, { shipping: address })).status, 400);
  await call("PATCH", `/admin/sellers/${a.user.id}`, boss, { status: "approved" });
  assert.equal(await listed(pa), true);

  assert.equal((await call("PUT", `/products/${pa}`, a.token, { published: false })).status, 200);
  assert.equal(await listed(pa), false);
  assert.equal((await call("POST", "/orders", buyer, { shipping: address })).status, 400);
  await call("PUT", `/products/${pa}`, a.token, { published: true });
  assert.equal(await listed(pa), true);
});

test("discounts price the order on the server; order filters and analytics agree", async () => {
  const login = async (email) => (await call("POST", "/auth/login", null, { email, password: "secret123" })).body.token;
  const boss = await login("boss@example.com");
  const a = await login("a@example.com");
  const b = await login("b@example.com");
  const buyer = await login("buyer@example.com");
  const pid = (await call("POST", "/products", a, { name: "sale", description: "d", price: 1000, discount: 25, category: "c", stock: 50 })).body.product._id;
  const get = async () => (await call("GET", `/products/${pid}`)).body.product;
  assert.equal((await get()).price, 750);
  for (const discount of [-1, 91, 2.5, "10"]) assert.equal((await call("PUT", `/products/${pid}`, a, { discount })).status, 400);
  assert.equal((await call("PUT", `/products/${pid}`, b, { discount: 50 })).status, 404);
  await call("PUT", `/products/${pid}`, a, { discount: 10 });
  assert.equal((await get()).price, 900);
  await call("PUT", `/products/${pid}`, a, { price: 2000 });
  assert.equal((await get()).price, 1800);

  const before = (await call("GET", "/seller/analytics", a)).body.summary;
  await fill(buyer, [[pid, 2]]);
  const order = (await call("POST", "/orders", buyer, { shipping: address })).body.order;
  assert.equal(order.subtotal, 3600);
  await call("PUT", `/orders/${order._id}/status`, boss, { status: "Delivered" });
  const stats = (await call("GET", "/seller/analytics?unit=month", a)).body;
  assert.equal(stats.summary.revenue, before.revenue + 3600);
  assert.equal(stats.trend.reduce((s, t) => s + t.revenue, 0), stats.summary.revenue);
  assert.equal((await call("GET", "/seller/analytics?to=2000-01-01", a)).body.summary.revenue, 0);
  assert.equal((await call("GET", "/seller/analytics", b)).body.products.some((p) => p._id === pid), false);

  const list = async (query, token = a) => (await call("GET", `/seller/orders?${query}`, token)).body;
  assert.equal((await list(`q=${order._id.slice(-6)}&status=Delivered`)).total, 1);
  assert.equal((await list(`q=${order._id}`, b)).total, 0);
  assert.equal((await list("to=2000-01-01")).total, 0);
  assert.equal((await list("page=99")).items.length, 0);
});

test("transactions, store profile, order details and admin seller views", async () => {
  const login = async (email) => (await call("POST", "/auth/login", null, { email, password: "secret123" })).body.token;
  const boss = await login("boss@example.com");
  const a = await login("a@example.com");
  const b = await login("b@example.com");
  const buyer = await login("buyer@example.com");
  const other = (await register("other", "other@example.com")).token;
  const pid = (await call("POST", "/products", a, { name: "last", description: "d", price: 100, category: "c", stock: 1 })).body.product._id;

  // Order creation fails after stock was taken: the transaction must undo everything.
  await fill(buyer, [[pid, 1]]);
  const db = mongoose.connection.db;
  await db.command({ collMod: "orders", validator: { nope: { $exists: true } } });
  assert.equal((await call("POST", "/orders", buyer, { shipping: address })).status, 500);
  await db.command({ collMod: "orders", validator: {} });
  assert.equal(await stockOf(pid), 1);
  assert.equal((await call("GET", "/cart", buyer)).body.cart.items.length, 1);

  await fill(other, [[pid, 1]]);
  const results = await Promise.all([buyer, other].map((t) => call("POST", "/orders", t, { shipping: address })));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 400]);
  assert.equal(await stockOf(pid), 0);
  const id = results.find((r) => r.status === 201).body.order._id;
  await Promise.all([1, 2].map(() => call("PUT", `/orders/${id}/status`, boss, { status: "Cancelled" })));
  assert.equal(await stockOf(pid), 1);

  const profile = { storeName: "Alpha", storeDescription: "Hi", storePhone: "0300 1234567", storeLogo: "" };
  assert.equal((await call("PUT", "/seller/profile", buyer, profile)).status, 403);
  assert.equal((await call("PUT", "/seller/profile", a, { ...profile, storePhone: "x" })).status, 400);
  assert.equal((await call("PUT", "/seller/profile", a, profile)).status, 200);
  assert.equal((await call("GET", `/products/${pid}`)).body.product.createdBy.storeName, "Alpha");
  assert.notEqual((await call("GET", "/seller/me", b)).body.storeName, "Alpha");

  assert.equal((await call("GET", `/seller/orders/${id}`, a)).status, 200);
  assert.equal((await call("GET", `/seller/orders/${id}`, b)).status, 404);
  const found = (await call("GET", "/admin/sellers?q=Alpha&status=approved", boss)).body.items;
  assert.equal(found.length, 1);
  assert.equal((await call("GET", `/admin/sellers/${found[0]._id}`, a)).status, 403);
  assert.ok((await call("GET", `/admin/sellers/${found[0]._id}`, boss)).body.products.length);
});
