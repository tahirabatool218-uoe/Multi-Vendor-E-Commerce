// Deterministic webhook processing failure tests. These use injected failures;
// payment.test.mjs covers HTTP, MongoDB persistence, and SafePay stand-in flows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { processSafepayEvent } from "../dist/src/controllers/paymentController.js";

const payment = { _id: "payment-test", order: "order-test", eventIds: [] };
const event = { token: "evt_test", type: "payment.succeeded", data: { tracker: "track_test" } };

const dependencies = (overrides = {}) => ({
  findPayment: async () => payment,
  reconcilePayment: async () => "paid",
  recordFailure: async () => {},
  recordEvent: async () => {},
  ...overrides
});

test("webhook database read failure is retryable and returns 503", async () => {
  const result = await processSafepayEvent(event, "body", dependencies({
    findPayment: async () => { throw new Error("simulated database read failure"); }
  }));
  assert.equal(result.status, 503);
  assert.equal(result.stage, "processing_failed");
  assert.equal(result.reason, "dependency_failure");
  assert.equal(result.errorType, "Error");
});

test("webhook database event-recording failure is retryable and returns 503", async () => {
  const result = await processSafepayEvent(event, "body", dependencies({
    recordEvent: async () => { throw new Error("simulated database write failure"); }
  }));
  assert.equal(result.status, 503);
  assert.equal(result.stage, "processing_failed");
  assert.equal(result.reason, "dependency_failure");
  assert.equal(result.errorType, "Error");
});

test("SafePay confirmation failure is retryable and does not record event as complete", async () => {
  let recorded = false;
  const result = await processSafepayEvent(event, "body", dependencies({
    reconcilePayment: async () => { throw new Error("simulated SafePay outage"); },
    recordEvent: async () => { recorded = true; }
  }));
  assert.equal(result.status, 503);
  assert.equal(result.stage, "processing_failed");
  assert.equal(result.reason, "dependency_failure");
  assert.equal(recorded, false);
});
