import type { Request, Response } from "express";
import { isValidObjectId } from "mongoose";
import Order from "../models/Order";
import Payment from "../models/Payment";
import type { IdParams } from "../types/requests";
import { getErrorMessage } from "../utils/errors";
import {
  checkoutUrl,
  createAuthToken,
  createTracker,
  safepayConfig,
  SIGNATURE_HEADER,
  signatureScope,
  toMinorUnits
} from "../services/safepay";
import { reconcileOrder, reconcilePayment, recordFailure } from "../services/payments";
import type { SignatureScope } from "../services/safepay";

type WebhookEventDependencies = {
  findPayment: (tracker: string) => Promise<any>;
  reconcilePayment: typeof reconcilePayment;
  recordFailure: typeof recordFailure;
  recordEvent: (payment: any, eventId: string) => Promise<unknown>;
};

export const processSafepayEvent = async (
  event: any,
  scope: SignatureScope,
  dependencies: WebhookEventDependencies = {
    findPayment: (tracker) => Payment.findOne({ tracker }),
    reconcilePayment,
    recordFailure,
    recordEvent: (payment, eventId) => Payment.updateOne({ _id: payment._id }, { $addToSet: { eventIds: eventId } })
  }
): Promise<{ status: number; body: Record<string, unknown>; stage: string; eventType: string; orderId?: string; reason?: string; errorType?: string }> => {
  const type = typeof event?.type === "string" ? event.type : "unknown";
  const tracker = event?.data?.tracker;
  if ((type === "payment.succeeded" || type === "payment.failed") && typeof tracker !== "string") {
    return { status: 200, body: { received: true, ignored: true, reason: "missing_tracker" }, stage: "event_ignored", eventType: type, reason: "missing_tracker" };
  }

  try {
    const payment = (type === "payment.succeeded" || type === "payment.failed") && typeof tracker === "string"
      ? await dependencies.findPayment(tracker)
      : null;
    if (!payment) {
      const reason = type === "payment.succeeded" || type === "payment.failed" ? "unknown_tracker" : "unsupported_event";
      return { status: 200, body: { received: true, ignored: true }, stage: "event_ignored", eventType: type, reason };
    }

    const orderId = String(payment.order);
    const eventId = typeof event.token === "string" ? event.token : "";
    if (eventId && payment.eventIds.includes(eventId)) {
      return { status: 200, body: { received: true, duplicate: true }, stage: "duplicate_ignored", eventType: type, orderId };
    }

    if (type === "payment.succeeded") {
      const outcome = await dependencies.reconcilePayment(payment);
      if (outcome === "pending") {
        return { status: 503, body: { message: "Payment not confirmed yet" }, stage: "verification_pending", eventType: type, orderId, reason: "not_confirmed" };
      }
      if (outcome === "mismatch") {
        return { status: 200, body: { received: true, ignored: true, reason: "verification_mismatch" }, stage: "verification_rejected", eventType: type, orderId, reason: "amount_or_currency_mismatch" };
      }
    } else if (type === "payment.failed") {
      // With a data-only signature the event type is unsigned, so confirm with Safepay first.
      if (scope === "data" && (await dependencies.reconcilePayment(payment)) === "paid") {
        return { status: 200, body: { received: true }, stage: "payment_verified", eventType: type, orderId };
      }
      await dependencies.recordFailure(payment, String(event.data?.message ?? "Payment failed"));
    }

    if (eventId) await dependencies.recordEvent(payment, eventId);
    return { status: 200, body: { received: true }, stage: "processed", eventType: type, orderId };
  } catch (error) {
    return {
      status: 503,
      body: { message: "Could not process the event" },
      stage: "processing_failed",
      eventType: type,
      reason: "dependency_failure",
      errorType: error instanceof Error ? error.name : "UnknownError"
    };
  }
};

// Public: tells the checkout page whether to offer online payment. No keys.
export const getPaymentConfig = (_req: Request, res: Response): void => {
  res.json({ safepay: safepayConfig().enabled });
};

// Starts (or restarts) hosted checkout for the caller's own order.
export const createSafepaySession = async (req: Request<IdParams>, res: Response): Promise<void> => {
  try {
    const { enabled, currency } = safepayConfig();
    if (!enabled) {
      res.status(503).json({ message: "Online payment is not available right now" });
      return;
    }

    const owned = { _id: req.params.id, user: req.user!.id, paymentMethod: "safepay" as const };
    let order = isValidObjectId(req.params.id) ? await Order.findOne(owned) : null;
    if (!order) {
      res.status(404).json({ message: "Order not found" });
      return;
    }

    // An earlier attempt may have succeeded without us hearing about it.
    await reconcileOrder(order._id, true);
    order = await Order.findOne(owned);

    if (!order || order.status === "Cancelled") {
      res.status(409).json({ message: "This order was cancelled and cannot be paid" });
      return;
    }
    if (order.paymentStatus === "paid") {
      res.status(409).json({ message: "This order is already paid" });
      return;
    }

    // The amount comes from the stored order, never from the request.
    const amount = toMinorUnits(order.totalAmount);
    const orderId = String(order._id);
    const tracker = await createTracker(amount, orderId);
    const tbt = await createAuthToken();

    // Saved before the customer leaves, so a webhook can always be matched.
    await Payment.create({ order: order._id, user: order.user, tracker, amount, currency });
    await Order.updateOne(
      { _id: order._id, paymentStatus: "failed" },
      { $set: { paymentStatus: "pending" } }
    );

    res.status(201).json({ url: checkoutUrl(tracker, tbt, orderId) });
  } catch (error) {
    console.error("Could not start Safepay checkout:", getErrorMessage(error));
    res.status(502).json({ message: "Could not start the payment. Please try again." });
  }
};

// Called by the return page. The browser supplies only the order id; the result
// comes from Safepay.
export const verifyOrderPayment = async (req: Request<IdParams>, res: Response): Promise<void> => {
  try {
    const order = isValidObjectId(req.params.id)
      ? await Order.findOne({ _id: req.params.id, user: req.user!.id, paymentMethod: "safepay" })
      : null;
    if (!order) {
      res.status(404).json({ message: "Order not found" });
      return;
    }

    const checked = safepayConfig().enabled ? await reconcileOrder(order._id) : false;
    const fresh = await Order.findById(order._id).select("status paymentStatus refundRequired totalAmount");

    res.json({ checked, order: fresh });
  } catch (error) {
    console.error("Could not verify payment:", getErrorMessage(error));
    res.status(500).json({ message: "Could not check the payment. Please try again." });
  }
};

// Safepay -> us. The body is the raw Buffer (see server.ts). A non-2xx answer
// makes Safepay send the event again.
export const safepayWebhook = async (req: Request, res: Response): Promise<void> => {
  const endpoint = "/api/payments/safepay/webhook";
  console.info(JSON.stringify({ level: "info", component: "safepay.webhook", stage: "received", method: req.method, endpoint }));
  const { enabled, webhookSecret } = safepayConfig();
  if (!enabled || !webhookSecret) {
    console.error(JSON.stringify({ level: "error", component: "safepay.webhook", stage: "configuration_rejected", endpoint, reason: "webhook_not_configured" }));
    res.status(503).json({ message: "Webhooks are not configured" });
    return;
  }

  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  const scope = signatureScope(raw, req.headers[SIGNATURE_HEADER], webhookSecret);
  if (!scope) {
    console.warn(JSON.stringify({ level: "warn", component: "safepay.webhook", stage: "signature_rejected", endpoint, verified: false }));
    res.status(401).json({ message: "Invalid signature" });
    return;
  }
  console.info(JSON.stringify({ level: "info", component: "safepay.webhook", stage: "signature_verified", endpoint, verified: true, signatureScope: scope }));

  let event: any;
  try {
    event = JSON.parse(raw.toString("utf8"));
  } catch {
    console.warn(JSON.stringify({ level: "warn", component: "safepay.webhook", stage: "payload_rejected", endpoint, reason: "invalid_json" }));
    res.status(400).json({ message: "Invalid payload" });
    return;
  }

  console.info(JSON.stringify({ level: "info", component: "safepay.webhook", stage: "event_received", endpoint, eventType: typeof event?.type === "string" ? event.type : "unknown" }));
  const result = await processSafepayEvent(event, scope);
  const level = result.status >= 500 ? "error" : result.status >= 400 || result.stage === "verification_rejected" ? "warn" : "info";
  console[level](JSON.stringify({ level, component: "safepay.webhook", stage: result.stage, endpoint, eventType: result.eventType, ...(result.orderId ? { orderId: result.orderId } : {}), ...(result.reason ? { reason: result.reason } : {}), ...(result.errorType ? { errorType: result.errorType } : {}), ...(result.stage === "processed" ? { signatureScope: scope, databaseUpdate: "succeeded" } : {}), retryable: result.status >= 500 }));
  res.status(result.status).json(result.body);
};
