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

  for (const [key, name] of [["sellerA", "Alpha Store"], ["sellerB", "Beta Traders"]]) {
    await register(name, `${key}@example.com`);
    await mongoose.connection.collection("users").updateOne({ email: `${key}@example.com`.toLowerCase() }, { $set: { role: "admin" } });
    ctx[key] = (await call("POST", "/auth/login", null, { email: `${key}@example.com`, password: "secret123" })).body.token;
  }
  assert.equal((await call("POST", "/categories", ctx.sellerA, { name: "c" })).status, 201);
  const make = async (token, name, price, stock) =>
    (await call("POST", "/products", token, { name, description: "d", price, category: "c", stock }).then((r) => (assert.equal(r.status, 201, JSON.stringify(r.body)), r))).body.product._id;
  ctx.mug = await make(ctx.sellerA, "Mug", 500, 20);
  ctx.lamp = await make(ctx.sellerB, "Lamp", 6000, 5);
  ctx.rare = await make(ctx.sellerB, "Rare", 10, 1);
  ctx.buyer = (await register("Buyer One", "buyer@example.com")).token;
  ctx.other = (await register("Buyer Two", "other@example.com")).token;
});

after(async () => {
  server?.kill();
  await mongoose.disconnect();
});

test("protected endpoints reject guests", async () => {
  for (const [m, p] of [["GET", "/cart"], ["POST", "/orders"], ["GET", "/orders/my-orders"], ["GET", "/users/me"]]) {
    assert.equal((await call(m, p)).status, 401, `${m} ${p}`);
  }
});

test("cart: add, update, remove, stock limits, per-seller totals", async () => {
  await fill(ctx.buyer, [[ctx.mug, 2], [ctx.lamp, 1]]);
  let res = await call("GET", "/cart", ctx.buyer);
  assert.equal(res.body.summary.subtotal, 7000);
  assert.equal(res.body.summary.shippingFee, 100); // Alpha pays, Beta is over the free threshold
  assert.equal(res.body.summary.total, 7100);
  assert.equal(res.body.summary.sellers.length, 2);
  assert.equal(res.body.cart.items[0].product.createdBy.name, "Alpha Store");
  assert.equal(res.body.cart.items[0].product.createdBy.email, undefined);

  assert.equal((await call("PUT", `/cart/${ctx.mug}`, ctx.buyer, { quantity: 21 })).status, 400);
  assert.equal((await call("PUT", `/cart/${ctx.mug}`, ctx.buyer, { quantity: 1.5 })).status, 400);
  assert.equal((await call("POST", "/cart", ctx.buyer, { productId: "nope", quantity: 1 })).status, 404);
  res = await call("PUT", `/cart/${ctx.mug}`, ctx.buyer, { quantity: 3 });
  assert.equal(res.body.summary.subtotal, 7500);
  res = await call("DELETE", `/cart/${ctx.lamp}`, ctx.buyer);
  assert.equal(res.body.summary.total, 1600);
  assert.equal((await call("GET", "/cart", ctx.other)).body.cart.items.length, 0);
});

test("cart drops products that were deleted", async () => {
  const gone = (await call("POST", "/products", ctx.sellerA, { name: "Gone", description: "d", price: 1, category: "c", stock: 3 })).body.product._id;
  await fill(ctx.buyer, [[gone, 1]]);
  await call("DELETE", `/products/${gone}`, ctx.sellerA);
  const res = await call("GET", "/cart", ctx.buyer);
  assert.equal(res.body.removedCount, 1);
  assert.equal(res.body.cart.items.length, 0);
});

test("checkout validates input and server-side totals", async () => {
  await fill(ctx.buyer, [[ctx.mug, 2], [ctx.lamp, 1]]);
  assert.equal((await call("POST", "/orders", ctx.buyer, {})).status, 400);
  assert.equal((await call("POST", "/orders", ctx.buyer, { shipping: { ...address, phone: "x" } })).status, 400);
  assert.equal((await call("POST", "/orders", ctx.buyer, { shipping: address, paymentMethod: "card" })).status, 400);
  assert.equal((await call("POST", "/orders", ctx.buyer, { shipping: address, expectedTotal: 1 })).status, 409);
  assert.equal(await stockOf(ctx.mug), 20);
});

test("multi-seller order, idempotent retry, address saved, owner-only access", async () => {
  await fill(ctx.buyer, [[ctx.mug, 2], [ctx.lamp, 1]]);
  const body = { shipping: address, saveAddress: true, idempotencyKey: "attempt-0001", expectedTotal: 7100, totalAmount: 1 };
  const first = await call("POST", "/orders", ctx.buyer, body);
  assert.equal(first.status, 201);
  const order = first.body.order;
  assert.equal(order.totalAmount, 7100);
  assert.deepEqual(order.items.map((i) => i.sellerName), ["Alpha Store", "Beta Traders"]);
  assert.equal(order.sellers.length, 2);
  assert.equal(order.paymentMethod, "cod");
  ctx.orderId = order._id;

  const retry = await call("POST", "/orders", ctx.buyer, body);
  assert.equal(retry.status, 200);
  assert.equal(retry.body.order._id, order._id);
  assert.equal(await stockOf(ctx.mug), 18);
  assert.equal((await call("GET", "/cart", ctx.buyer)).body.cart.items.length, 0);
  assert.equal((await call("GET", "/users/me", ctx.buyer)).body.user.addresses.length, 1);

  assert.equal((await call("GET", `/orders/${order._id}`, ctx.buyer)).status, 200);
  assert.equal((await call("GET", `/orders/${order._id}`, ctx.other)).status, 403);
  assert.equal((await call("GET", "/orders/garbage", ctx.buyer)).status, 404);
  assert.equal((await call("POST", `/orders/${order._id}/cancel`, ctx.other)).status, 404);
  assert.equal((await call("GET", "/orders/my-orders", ctx.other)).body.count, 0);
});

test("simultaneous submits create exactly one order", async () => {
  for (let round = 0; round < 5; round += 1) {
    await fill(ctx.buyer, [[ctx.mug, 1]]);
    const before = (await call("GET", "/orders/my-orders", ctx.buyer)).body.count;
    const stock = await stockOf(ctx.mug);
    // Different keys (two tabs) and no key at all must be safe too.
    await Promise.all([{}, {}, { idempotencyKey: `tab-a-${round}-xx` }, { idempotencyKey: `tab-b-${round}-xx` }]
      .map((extra) => call("POST", "/orders", ctx.buyer, { shipping: address, ...extra })));
    assert.equal((await call("GET", "/orders/my-orders", ctx.buyer)).body.count, before + 1);
    assert.equal(await stockOf(ctx.mug), stock - 1);
  }
});

test("two customers cannot both buy the last unit; the loser keeps the cart", async () => {
  await fill(ctx.buyer, [[ctx.rare, 1]]);
  await fill(ctx.other, [[ctx.rare, 1]]);
  const results = await Promise.all([ctx.buyer, ctx.other].map((t) => call("POST", "/orders", t, { shipping: address })));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 400]);
  assert.equal(await stockOf(ctx.rare), 0);
  const loser = results[0].status === 400 ? ctx.buyer : ctx.other;
  assert.equal((await call("GET", "/cart", loser)).body.cart.items.length, 1);
});

test("cancelling restores stock once; rules are enforced", async () => {
  const mug = await stockOf(ctx.mug);
  const lamp = await stockOf(ctx.lamp);
  const results = await Promise.all([1, 2, 3].map(() => call("POST", `/orders/${ctx.orderId}/cancel`, ctx.buyer)));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 400, 400]);
  assert.equal(await stockOf(ctx.mug), mug + 2);
  assert.equal(await stockOf(ctx.lamp), lamp + 1);
  assert.equal((await call("PUT", `/orders/${ctx.orderId}/status`, ctx.sellerA, { status: "Pending" })).status, 400);
  assert.equal((await call("DELETE", `/orders/${ctx.orderId}`, ctx.sellerA)).status, 200);
  assert.equal(await stockOf(ctx.mug), mug + 2);
});

test("admin status changes: history, restock on cancel, shipped is not cancellable", async () => {
  const place = async () => {
    await fill(ctx.buyer, [[ctx.mug, 1]]);
    return (await call("POST", "/orders", ctx.buyer, { shippingAddress: "Legacy plain string address" })).body.order._id;
  };
  const stock = await stockOf(ctx.mug);
  const shipped = await place();
  assert.equal((await call("PUT", `/orders/${shipped}/status`, ctx.buyer, { status: "Shipped" })).status, 403);
  const res = await call("PUT", `/orders/${shipped}/status`, ctx.sellerA, { status: "Shipped" });
  assert.deepEqual(res.body.order.statusHistory.map((h) => h.status), ["Pending", "Shipped"]);
  assert.equal((await call("POST", `/orders/${shipped}/cancel`, ctx.buyer)).status, 400);

  const cancelled = await place();
  await call("PUT", `/orders/${cancelled}/status`, ctx.sellerA, { status: "Cancelled" });
  assert.equal(await stockOf(ctx.mug), stock - 1);
  assert.equal((await call("GET", "/orders", ctx.sellerA)).status, 200);
});

test("profile and address book", async () => {
  let res = await call("PUT", "/users/me", ctx.buyer, { name: "New Name", phone: "0300 7654321", role: "admin" });
  assert.equal(res.body.user.name, "New Name");
  assert.equal(res.body.user.role, "user");
  assert.equal(res.body.user.password, undefined);
  assert.equal((await call("PUT", "/users/me", ctx.buyer, { email: "new@example.com" })).status, 400);
  assert.equal((await call("PUT", "/users/me", ctx.buyer, { email: "other@example.com", currentPassword: "secret123" })).status, 400);
  assert.equal((await call("PUT", "/users/me", ctx.buyer, { email: "new@example.com", currentPassword: "secret123" })).status, 200);

  res = await call("POST", "/users/me/addresses", ctx.buyer, { ...address, address: "99 Second Road", label: "Office", isDefault: true });
  assert.equal(res.status, 201);
  const [home, office] = res.body.user.addresses;
  assert.deepEqual([home.isDefault, office.isDefault], [false, true]);
  assert.equal((await call("PUT", `/users/me/addresses/${office._id}`, ctx.other, address)).status, 404);
  assert.equal((await call("DELETE", `/users/me/addresses/${office._id}`, ctx.other)).status, 404);
  assert.equal((await call("POST", "/users/me/addresses", ctx.buyer, { ...address, city: "" })).status, 400);
  res = await call("DELETE", `/users/me/addresses/${office._id}`, ctx.buyer);
  assert.equal(res.body.user.addresses[0].isDefault, true);

  await fill(ctx.buyer, [[ctx.mug, 1]]);
  assert.equal((await call("POST", "/orders", ctx.other, { addressId: home._id })).status, 400);
  assert.equal((await call("POST", "/orders", ctx.buyer, { addressId: home._id })).status, 201);
});

test("orders stored before Phase 3 can still be read and cancelled", async () => {
  const stock = await stockOf(ctx.mug);
  const users = mongoose.connection.collection("users");
  const owner = await users.findOne({ email: "other@example.com" });
  const { insertedId } = await mongoose.connection.collection("orders").insertOne({
    user: owner._id,
    items: [{ product: new mongoose.Types.ObjectId(ctx.mug), name: "Mug", price: 500, quantity: 2 }],
    totalAmount: 1000, shippingAddress: "Old format", status: "Pending",
    createdAt: new Date(), updatedAt: new Date()
  });
  const res = await call("GET", `/orders/${insertedId}`, ctx.other);
  assert.equal(res.status, 200);
  assert.equal(res.body.order.subtotal, undefined);
  assert.equal(res.body.order.items[0].product.createdBy.name, "Alpha Store");
  assert.equal((await call("POST", `/orders/${insertedId}/cancel`, ctx.other)).status, 200);
  assert.equal(await stockOf(ctx.mug), stock + 2);
});

test("phase 4: categories, admin access and status rules", async () => {
  const user = (await register("Buyer Four", "four@example.com")).token;
  for (const path of ["/admin/stats", "/admin/customers"]) {
    assert.equal((await call("GET", path, user)).status, 403);
    assert.equal((await call("GET", path)).status, 401);
  }
  assert.equal((await call("POST", "/categories", user, { name: "x" })).status, 403);
  assert.equal((await call("POST", "/categories", ctx.sellerA, { name: " C " })).status, 409);
  const [c] = (await call("GET", "/categories")).body.categories;
  assert.equal((await call("DELETE", `/categories/${c._id}`, ctx.sellerA)).status, 409);
  assert.equal((await call("PUT", `/categories/${c._id}`, ctx.sellerA, { name: "Home" })).status, 200);
  const product = (await call("GET", `/products/${ctx.mug}`)).body.product;
  assert.equal(product.category, "Home");
  assert.equal(product.createdBy.email, undefined);
  assert.equal((await call("PUT", `/products/${ctx.mug}`, ctx.sellerA, { category: "nope" })).status, 400);
  const customers = (await call("GET", "/admin/customers", ctx.sellerA)).body.items;
  assert.ok(customers.every((u) => !("password" in u)));
});

test("phase 4: admin lists, details, stats and product CRUD", async () => {
  const get = async (path) => (await call("GET", "/admin" + path, ctx.sellerA)).body;
  const make = { name: "Zed (1)", description: "d", price: 7, category: "Home", stock: 0 };
  assert.equal((await call("POST", "/products", ctx.sellerA, { ...make, stock: 1.5 })).status, 400);
  const id = (await call("POST", "/products", ctx.sellerA, make)).body.product._id;
  assert.deepEqual((await get("/products?q=(1)&stock=out&min=7&max=7&category=Home")).items.map((p) => p._id), [id]);
  assert.equal((await call("PUT", `/products/${id}`, ctx.sellerA, { price: 9 })).body.product.price, 9);
  assert.equal((await call("DELETE", `/products/${id}`, ctx.sellerA)).status, 200);
  assert.equal((await get("/products?q=Zed")).total, 0);
  const all = await get("/orders");
  assert.ok(all.total > 0 && all.items.length <= 10);
  assert.equal((await get("/orders?page=999")).items.length, 0);
  assert.ok((await get("/orders?status=Cancelled")).items.every((o) => o.status === "Cancelled"));
  assert.equal((await get("/orders?from=2099-01-01")).total, 0);
  const order = all.items[0];
  assert.equal((await get(`/orders?q=${order._id}`)).total, 1);
  assert.equal((await get(`/orders/${order._id}`)).order.totalAmount, order.totalAmount);
  const stats = await get("/stats");
  assert.equal(stats.orders, all.total);
  const delivered = await get("/orders?status=Delivered");
  if (delivered.pages === 1) assert.equal(stats.revenue, delivered.items.reduce((n, o) => n + o.totalAmount, 0));
});
