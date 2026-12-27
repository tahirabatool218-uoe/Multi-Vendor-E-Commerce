// Regressions for "Account unavailable" and "Something went wrong" (seller page).
// Needs a throwaway MongoDB; the database is DROPPED.
import { spawn } from "node:child_process";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

const MONGO = process.env.TEST_MONGO_URI;
if (!MONGO || !/test/i.test(new URL(MONGO).pathname)) {
  throw new Error("Set TEST_MONGO_URI to a database whose name contains 'test' (it is dropped).");
}
const PORT = 5056;
const env = { ...process.env, PORT: String(PORT), MONGO_URI: MONGO, JWT_SECRET: "test-only", JWT_EXPIRES_IN: "1h" };
let server;

const call = async (method, path, token, body) => {
  const res = await fetch(`http://127.0.0.1:${PORT}/api${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: res.status, body: await res.json() };
};
const register = async (email) =>
  (await call("POST", "/auth/register", null, { name: "Test User", email, password: "secret123" })).body;

before(async () => {
  await mongoose.connect(MONGO);
  await mongoose.connection.dropDatabase();
  server = spawn(process.execPath, ["dist/server.js"], { env, stdio: ["ignore", "pipe", "inherit"] });
  await new Promise((resolve) => server.stdout.on("data", (d) => String(d).includes("MongoDB connected") && resolve()));
  await new Promise((r) => setTimeout(r, 1000));
});
after(async () => {
  server?.kill();
  await mongoose.disconnect();
});

test("a second backend on a busy port exits instead of claiming to run", async () => {
  const second = spawn(process.execPath, ["dist/server.js"], { env, stdio: ["ignore", "pipe", "pipe"], timeout: 15000 });
  let out = "";
  let err = "";
  second.stdout.on("data", (d) => (out += d));
  second.stderr.on("data", (d) => (err += d));
  const code = await new Promise((resolve) => second.on("close", resolve));
  assert.equal(code, 1);
  assert.match(err, /already in use/);
  assert.doesNotMatch(out, /Server running/);
});

test("customer account: profile and saved addresses", async () => {
  const { token } = await register("account@example.com");
  const me = await call("GET", "/users/me", token);
  assert.equal(me.status, 200);
  assert.equal(me.body.user.email, "account@example.com");
  assert.deepEqual(me.body.user.addresses, []);
  const edit = await call("PUT", "/users/me", token, { name: "New Name", phone: "0300 1234567" });
  assert.equal(edit.body.user.name, "New Name");
  const address = { fullName: "Test User", phone: "0300 1234567", address: "12 Sample Street", city: "Lahore", postalCode: "54000" };
  const added = await call("POST", "/users/me/addresses", token, address);
  assert.equal(added.status, 201);
  const id = added.body.user.addresses[0]._id;
  assert.equal((await call("PUT", `/users/me/addresses/${id}`, token, { ...address, city: "Karachi" })).body.user.addresses[0].city, "Karachi");
  assert.deepEqual((await call("DELETE", `/users/me/addresses/${id}`, token)).body.user.addresses, []);
});

test("seller application: apply, duplicate, reject, reapply, approve, suspend", async () => {
  const boss = await register("boss@example.com");
  await mongoose.connection.collection("users").updateOne({ email: "boss@example.com" }, { $set: { role: "admin" } });
  const admin = (await call("POST", "/auth/login", null, { email: "boss@example.com", password: "secret123" })).body.token;
  const { token, user } = await register("seller@example.com");
  const status = async () => (await call("GET", "/seller/me", token)).body.status;
  const apply = () => call("POST", "/seller/apply", token, { storeName: "My Store" });
  const set = (value) => call("PATCH", `/admin/sellers/${user.id}`, admin, { status: value });

  assert.equal(await status(), null);
  assert.equal((await apply()).status, 201);
  assert.equal(await status(), "pending");
  assert.equal((await apply()).status, 409);
  await set("rejected");
  assert.equal((await call("GET", "/seller/stats", token)).status, 403);
  assert.equal((await apply()).status, 201);
  await set("approved");
  assert.equal((await call("GET", "/seller/stats", token)).status, 200);
  await set("suspended");
  assert.equal((await call("GET", "/seller/stats", token)).status, 403);
  assert.equal((await apply()).status, 409);
  assert.ok(boss.token);
});

test("a token whose account is gone is rejected with 401", async () => {
  const { token, user } = await register("gone@example.com");
  await mongoose.connection.collection("users").deleteOne({ _id: new mongoose.Types.ObjectId(user.id) });
  for (const [method, path] of [["GET", "/users/me"], ["GET", "/seller/me"], ["POST", "/seller/apply"], ["GET", "/cart"]]) {
    assert.equal((await call(method, path, token, method === "POST" ? { storeName: "Ghost" } : undefined)).status, 401, path);
  }
});
