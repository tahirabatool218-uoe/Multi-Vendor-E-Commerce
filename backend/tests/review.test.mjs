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
const PORT = 5077;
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

test("purchase check, duplicates, moderation, authorization and averages", async () => {
  const users = mongoose.connection.collection("users");
  const boss = (await register("Boss", "boss@example.com")).token;
  await users.updateOne({ email: "boss@example.com" }, { $set: { role: "admin" } });
  const admin = (await call("POST", "/auth/login", null, { email: "boss@example.com", password: "secret123" })).body.token;
  await call("POST", "/categories", admin, { name: "c" });
  const id = (await call("POST", "/products", admin, { name: "p", description: "d", price: 100, category: "c", stock: 9 })).body.product._id;
  const buyers = [await register("A", "a@example.com"), await register("B", "b@example.com")];
  const path = `/reviews/product/${id}`;
  const good = { rating: 5, comment: "Great item" };
  const product = async () => (await call("GET", `/products/${id}`)).body.product;

  assert.equal((await call("POST", path, null, good)).status, 401);
  assert.equal((await call("POST", path, buyers[0].token, good)).status, 403); // never bought
  const orders = mongoose.connection.collection("orders");
  for (const b of buyers) {
    await fill(b.token, [[id, 1]]);
    assert.equal((await call("POST", "/orders", b.token, { shipping: address })).status, 201);
  }
  assert.equal((await call("POST", path, buyers[0].token, good)).status, 403); // not delivered
  await orders.updateMany({}, { $set: { status: "Cancelled" } });
  assert.equal((await call("POST", path, buyers[0].token, good)).status, 403);
  await orders.updateMany({}, { $set: { status: "Delivered" } });
  for (const bad of [{ rating: 0, comment: "Great" }, { rating: 6, comment: "Great" }, { rating: 4.5, comment: "Great" }, { rating: 5, comment: " " }]) {
    assert.equal((await call("POST", path, buyers[0].token, bad)).status, 400);
  }

  const both = await Promise.all([call("POST", path, buyers[0].token, good), call("POST", path, buyers[0].token, good)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 409]);
  const second = await call("POST", path, buyers[1].token, { rating: 2, comment: "Not for me" });
  assert.equal(second.status, 201);
  assert.equal((await call("GET", path)).body.total, 2); // published at once, good or bad
  assert.deepEqual([(await product()).rating, (await product()).reviewCount], [3.5, 2]);
  assert.equal((await call("GET", "/reviews/mine", buyers[0].token)).body.items.length, 1);

  const list = (await call("GET", `/admin/reviews?product=${id}`, admin)).body.items;
  assert.equal(list.length, 2);
  for (const token of [null, buyers[0].token]) {
    const status = token ? 403 : 401;
    assert.equal((await call("GET", "/admin/reviews", token)).status, status);
    assert.equal((await call("PATCH", `/admin/reviews/${list[0]._id}`, token, { status: "approved" })).status, status);
    assert.equal((await call("DELETE", `/admin/reviews/${list[0]._id}`, token)).status, status);
  }
  for (const r of list) assert.equal((await call("PATCH", `/admin/reviews/${r._id}`, admin, { status: "approved" })).status, 200);
  assert.deepEqual([(await product()).rating, (await product()).reviewCount], [3.5, 2]);
  const shown = (await call("GET", path)).body.items;
  assert.equal(shown.length, 2);
  assert.equal(shown[0].user.email, undefined);

  const low = second.body.review._id;
  await call("PATCH", `/admin/reviews/${low}`, admin, { status: "rejected" });
  assert.deepEqual([(await product()).rating, (await product()).reviewCount], [5, 1]);
  await call("PATCH", `/admin/reviews/${low}`, admin, { status: "approved" });
  assert.equal((await call("DELETE", `/admin/reviews/${low}`, admin)).status, 200);
  assert.deepEqual([(await product()).rating, (await product()).reviewCount], [5, 1]);

  // Own review: edit, breakdown, delete; strangers cannot touch it.
  const mine = (await call("GET", "/reviews/mine", buyers[0].token)).body.items[0]._id;
  const change = { rating: 3, comment: "Changed my mind" };
  assert.equal((await call("PUT", `/reviews/${mine}`, buyers[1].token, change)).status, 404);
  assert.equal((await call("DELETE", `/reviews/${mine}`, buyers[1].token)).status, 404);
  assert.equal((await call("PUT", `/reviews/${mine}`, buyers[0].token, change)).status, 200);
  assert.equal((await product()).rating, 3);
  assert.equal((await call("GET", path)).body.breakdown.find((b) => b.stars === 3).count, 1);
  await call("PATCH", `/admin/reviews/${mine}`, admin, { status: "rejected" });
  assert.equal((await call("DELETE", `/reviews/${mine}`, buyers[0].token)).status, 404);
  await call("PATCH", `/admin/reviews/${mine}`, admin, { status: "approved" });
  assert.equal((await call("DELETE", `/reviews/${mine}`, buyers[0].token)).status, 200);
  assert.equal((await product()).reviewCount, 0);

  assert.equal((await call("GET", "/seller/reviews", buyers[0].token)).status, 403);
  const pw = (current) => call("PUT", "/users/me/password", buyers[0].token, { current, next: "newsecret1" });
  assert.equal((await pw("wrong")).status, 400);
  assert.equal((await pw("secret123")).status, 200);
  assert.equal((await call("POST", "/auth/login", null, { email: "a@example.com", password: "newsecret1" })).status, 200);
});
