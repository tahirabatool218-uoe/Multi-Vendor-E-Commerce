// The only place an order is marked as paid.
import type { Types } from "mongoose";
import Order from "../models/Order";
import Payment, { PaymentDocument } from "../models/Payment";
import { fetchTracker, SafepayError } from "./safepay";
import { getErrorMessage } from "../utils/errors";

export type Outcome = "paid" | "pending" | "mismatch";

// Safe to run any number of times, and concurrently, for the same payment.
const settle = async (payment: PaymentDocument): Promise<void> => {
  const paidAt = new Date();
  // The condition lets only one caller move the order to "paid".
  let order = await Order.findOneAndUpdate(
    { _id: payment.order, paymentStatus: { $in: ["pending", "failed"] } },
    { $set: { paymentStatus: "paid", paidAt, paymentTracker: payment.tracker } },
    { returnDocument: "after" }
  );
  const first = Boolean(order);
  order ??= await Order.findById(payment.order);

  const duplicate = !first && order?.paymentTracker !== payment.tracker;
  const needsRefund = !order || duplicate || order.status === "Cancelled";

  if (needsRefund) {
    if (order) await Order.updateOne({ _id: order._id }, { $set: { refundRequired: true } });
    console.error(JSON.stringify({
      level: "error",
      component: "safepay.payment",
      stage: "settlement_requires_refund",
      orderId: String(payment.order),
      reason: !order ? "order_missing" : duplicate ? "duplicate_charge" : "order_cancelled"
    }));
  }

  await Payment.updateOne(
    { _id: payment._id, status: { $ne: "paid" } },
    { $set: { status: "paid", paidAt, needsRefund }, $unset: { failureReason: 1 } }
  );
  console.info(JSON.stringify({
    level: "info",
    component: "safepay.payment",
    stage: "settled",
    orderId: String(payment.order),
    databaseUpdate: "succeeded",
    needsRefund
  }));
};

// Asks Safepay, server to server, what happened to one checkout attempt.
export const reconcilePayment = async (payment: PaymentDocument): Promise<Outcome> => {
  if (payment.status === "paid") return "paid";

  const tracker = await fetchTracker(payment.tracker);
  if (tracker.state !== "TRACKER_ENDED") return "pending";

  if (
    (tracker.token !== undefined && tracker.token !== payment.tracker) ||
    tracker.amount !== payment.amount ||
    tracker.currency !== payment.currency
  ) {
    console.error(JSON.stringify({
      level: "error",
      component: "safepay.payment",
      stage: "verification_rejected",
      orderId: String(payment.order),
      reason: "amount_or_currency_mismatch"
    }));
    return "mismatch";
  }

  await settle(payment);
  return "paid";
};

// Checks every unfinished attempt. With `strict`, throws when Safepay cannot be
// reached, so that a second charge is not started while the first is unknown.
export const reconcileOrder = async (orderId: Types.ObjectId | string, strict = false): Promise<boolean> => {
  const open = await Payment.find({ order: orderId, status: { $ne: "paid" } });
  let checked = true;
  for (const payment of open) {
    try {
      await reconcilePayment(payment);
    } catch (error) {
      console.error("Safepay status check failed:", getErrorMessage(error));
      checked = false;
      // A 4xx (for example a tracker from another account) will never succeed.
      const permanent = error instanceof SafepayError && error.status !== undefined && error.status < 500 &&
        error.status !== 408 && error.status !== 429;
      if (strict && !permanent) throw error;
    }
  }
  return checked;
};

export const recordFailure = async (payment: PaymentDocument, reason: string): Promise<void> => {
  await Payment.updateOne(
    { _id: payment._id, status: { $ne: "paid" } },
    { $set: { status: "failed", failureReason: reason.slice(0, 300) } }
  );
  // A late event for an older attempt must not change the order.
  const latest = await Payment.findOne({ order: payment.order }).sort({ createdAt: -1, _id: -1 });
  if (latest?.tracker !== payment.tracker) return;
  await Order.updateOne(
    { _id: payment.order, paymentStatus: { $in: ["pending", "failed"] } },
    { $set: { paymentStatus: "failed" } }
  );
};
