// HTTP caching and upload de-duplication. Needs a throwaway MongoDB; the database is DROPPED.
// Cloudinary is replaced by tests/mock-cloudinary-preload.mjs.
import { spawn } from "node:child_process";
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
let server, admin, buyer, productId;

// node:http, not fetch: fetch adds "Cache-Control: no-cache" to conditional requests,
// which tells Express to skip the 304.
const get = (path, headers = {}) =>
  new Promise((resolve, reject) => {
    http.get(BASE + path, { headers }, (res) => {
      let body = "";
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body }));
    }).on("error", reject);
  });
const send = async (method, path, token, body) => {
  const res = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: res.status, headers: res.headers, body: await res.json() };
};
const upload = async (bytes) => {
  const form = new FormData();
  form.append("image", new Blob([bytes], { type: "image/png" }), "photo.png");
  const res = await fetch(`${BASE}/upload/product-image`, { method: "POST", headers: { Authorization: `Bearer ${admin}` }, body: form });
  return { status: res.status, headers: res.headers, body: await res.json() };
};

before(async () => {
  await mongoose.connect(MONGO);
  await mongoose.connection.dropDatabase();
  server = spawn("node", ["--import", "./tests/mock-cloudinary-preload.mjs", "dist/server.js"], {
    env: { ...process.env, PORT: String(PORT), MONGO_URI: MONGO, JWT_SECRET: "test-secret" },
    stdio: "inherit"
  });
  for (let i = 0; i < 50; i++) {
    try { await get("/products"); break; } catch { await new Promise((r) => setTimeout(r, 200)); }
  }
  const register = async (name) => (await send("POST", "/auth/register", null, { name, email: `${name}@cache.test`, password: "secret123" })).body.token;
  admin = await register("admin");
  buyer = await register("buyer");
  await mongoose.connection.db.collection("users").updateOne({ email: "admin@cache.test" }, { $set: { role: "admin" } });
  admin = (await send("POST", "/auth/login", null, { email: "admin@cache.test", password: "secret123" })).body.token;
  await mongoose.connection.db.collection("categories").insertOne({ name: "Home", key: "home" });
  const made = await send("POST", "/products", admin, { name: "Lamp", description: "A lamp", price: 100, category: "Home", stock: 5, image: "https://example.com/a.png" });
  productId = made.body.product._id;
});

after(async () => {
  server?.kill();
  await mongoose.disconnect();
});

test("public catalog reads are revalidated and answer 304 when unchanged", async () => {
  for (const path of ["/products", `/products/${productId}`, "/categories", `/reviews/product/${productId}`]) {
    const first = await get(path);
    assert.equal(first.status, 200, path);
    assert.equal(first.headers["cache-control"], "public, no-cache", path);
    assert.match(first.headers.vary, /Authorization/, path);
    const again = await get(path, { "If-None-Match": first.headers.etag });
    assert.equal(again.status, 304, path);
    assert.equal(again.body, "", path);
  }
});

test("an edit or delete is visible on the next revalidation", async () => {
  const before = await get(`/products/${productId}`);
  const list = await get("/products");
  await send("PUT", `/products/${productId}`, admin, { price: 150, image: "https://example.com/b.png" });
  const after = await get(`/products/${productId}`, { "If-None-Match": before.headers.etag });
  assert.equal(after.status, 200);
  assert.equal(JSON.parse(after.body).product.price, 150);
  assert.equal(JSON.parse(after.body).product.image, "https://example.com/b.png");
  assert.equal((await get("/products", { "If-None-Match": list.headers.etag })).status, 200);

  const temp = await send("POST", "/products", admin, { name: "Temp", description: "x", price: 1, category: "Home", stock: 1 });
  const path = `/products/${temp.body.product._id}`;
  const cached = await get(path);
  await send("DELETE", path, admin);
  const gone = await get(path, { "If-None-Match": cached.headers.etag });
  assert.equal(gone.status, 404);
  assert.equal(gone.headers["cache-control"], "no-store");
});

test("tokens, private endpoints and errors are never stored", async () => {
  const auth = { Authorization: `Bearer ${buyer}` };
  for (const [path, headers] of [
    ["/products", auth], ["/categories", auth], ["/cart", auth], ["/orders/my-orders", auth],
    ["/users/me", auth], ["/refunds/mine", auth], ["/admin/products", { Authorization: `Bearer ${admin}` }],
    ["/cart", {}], ["/products/000000000000000000000000", {}]
  ]) {
    assert.equal((await get(path, headers)).headers["cache-control"], "no-store", path);
  }
  const login = await send("POST", "/auth/login", null, { email: "buyer@cache.test", password: "secret123" });
  assert.equal(login.headers.get("cache-control"), "no-store");
});

test("the same file is stored once; a different file gets a new URL", async () => {
  const first = await upload("image-one");
  assert.equal(first.status, 200);
  assert.equal(first.headers.get("cache-control"), "no-store");
  assert.equal((await upload("image-one")).body.url, first.body.url);
  assert.notEqual((await upload("image-two")).body.url, first.body.url);
});
