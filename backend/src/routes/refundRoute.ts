import { randomBytes } from "crypto";
import { Router, type Request, type Response } from "express";
import { isValidObjectId } from "mongoose";
import Order from "../models/Order";
import Payment from "../models/Payment";
import User from "../models/User";
import { Payout } from "../models/Finance";
import Refund, { REFUND_METHODS, REFUND_REASONS, TRANSITIONS } from "../models/Refund";
import { financial } from "../middleware/financial";
import protect from "../middleware/authMiddleware";
import admin from "../middleware/adminMiddleware";

const router = Router();
const fail = (res: Response, status: number, message: string) => { res.status(status).json({ message }); };
const cents = (n: number) => Math.round(n * 100);

const eligible = (o: any) =>
  (o.status === "Delivered" && (o.paymentMethod !== "safepay" || o.paymentStatus === "paid")) ||
  (o.status === "Cancelled" && o.paymentMethod === "safepay" && o.paymentStatus === "paid");

// Units per product not yet refunded. Rejected requests do not count.
const remaining = async (order: any) => {
  const prior = await Refund.find({ order: order._id, status: { $ne: "Rejected" } });
  const left = new Map<string, { name: string; price: number; quantity: number }>();
  for (const i of order.items) {
    const key = String(i.product);
    left.set(key, { name: i.name, price: i.price, quantity: (left.get(key)?.quantity ?? 0) + i.quantity });
  }
  for (const r of prior) for (const i of r.items) {
    const line = left.get(String(i.product));
    if (line) line.quantity -= i.quantity;
  }
  return { left, prior };
};

router.use(protect);

router.get("/eligible", async (req: Request, res: Response) => {
  const orders = await Order.find({ user: req.user!.id }).sort({ createdAt: -1 });
  const out = [];
  for (const o of orders.filter(eligible)) {
    const { left, prior } = await remaining(o);
    const items = [...left].filter(([, l]) => l.quantity > 0).map(([product, l]) => ({ product, ...l }));
    if (items.length && !prior.some((r: any) => r.open)) out.push({ _id: o._id, totalAmount: o.totalAmount, items });
  }
  res.json({ orders: out, reasons: REFUND_REASONS });
});

router.post("/", financial(async (req: Request, res: Response) => {
  const { orderId, items, reason, details = "" } = req.body ?? {};
  if (!isValidObjectId(orderId)) return fail(res, 400, "Choose an order");
  if (!REFUND_REASONS.includes(reason)) return fail(res, 400, "Choose a reason");
  if (typeof details !== "string" || details.length > 1000) return fail(res, 400, "Details must be under 1000 characters");
  const order = await Order.findOne({ _id: orderId, user: req.user!.id });
  if (!order) return fail(res, 404, "Order not found");
  if (!eligible(order)) return fail(res, 409, "This order is not eligible for a refund");
  const { left, prior } = await remaining(order);
  if (prior.some((r: any) => r.open)) return fail(res, 409, "This order already has an open refund request");
  if (!Array.isArray(items) || !items.length) return fail(res, 400, "Select at least one product");
  const picked = [];
  for (const i of items) {
    const line = left.get(String(i?.product));
    if (!line || !Number.isInteger(i.quantity) || i.quantity < 1 || i.quantity > line.quantity) return fail(res, 400, "Invalid product or quantity");
    left.delete(String(i.product)); // rejects the same product twice
    picked.push({ product: i.product, name: line.name, price: line.price, quantity: i.quantity });
  }
  // Shipping is returned only when the whole order is refunded in one request.
  const units = (list: { quantity: number }[]) => list.reduce((n, i) => n + i.quantity, 0);
  const full = !prior.length && units(picked) === units(order.items);
  const amount = full ? order.totalAmount : picked.reduce((n, i) => n + cents(i.price) * i.quantity, 0) / 100;
  try {
    const refund = await Refund.create({
      refundId: `RF-${randomBytes(5).toString("hex").toUpperCase()}`,
      order: order._id, user: order.user, items: picked, amount, reason, details,
      history: [{ status: "Requested", by: req.user!.id, at: new Date() }]
    });
    res.status(201).json(refund);
  } catch (error: any) {
    if (error?.code === 11000) return fail(res, 409, "This order already has an open refund request");
    throw error;
  }
}));

const page = async (filter: Record<string, unknown>, req: Request, res: Response) => {
  const current = Math.max(1, Math.floor(Number(req.query.page)) || 1);
  const total = await Refund.countDocuments(filter);
  const items = await Refund.find(filter).sort({ createdAt: -1 }).skip((current - 1) * 10).limit(10)
    .populate("user", "name email").populate("order", "status paymentMethod paymentStatus totalAmount shippingAddress createdAt items.product items.image");
  res.json({ items, total, pages: Math.max(1, Math.ceil(total / 10)) });
};

router.get("/", (req, res) => page({ user: req.user!.id }, req, res));

router.get("/admin/stats", admin, async (_req: Request, res: Response) => {
  const rows = await Refund.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]);
  res.json(Object.fromEntries(rows.map((x) => [x._id, x.count])));
});

// In-app notifications come from the recorded history, so they cannot drift from it.
router.get("/notifications", async (req: Request, res: Response) => {
  const isAdmin = req.user!.role === "admin";
  const list = await Refund.find(isAdmin ? {} : { user: req.user!.id }).sort({ updatedAt: -1 }).limit(20);
  const events = list.flatMap((x: any) => x.history
    .filter((h: any) => !isAdmin || h.status === "Requested")
    .map((h: any) => ({ refundId: x.refundId, status: h.status, at: h.at, kind: "refund" })));
  const payouts = await Payout.find(isAdmin ? {} : { seller: req.user!.id }).sort({ updatedAt: -1 }).limit(20);
  for (const p of payouts as any[]) for (const h of p.history) {
    if (!isAdmin || h.status === "Requested") events.push({ refundId: p.payoutId, status: h.status, at: h.at, kind: "payout" });
  }
  res.json(events.sort((a: any, b: any) => b.at - a.at).slice(0, 10));
});

router.get("/admin", admin, async (req: Request, res: Response) => {
  const filter: Record<string, unknown> = {};
  if (typeof req.query.status === "string" && req.query.status) filter.status = req.query.status;
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const users = await User.find({ $or: [{ name: rx }, { email: rx }] }).distinct("_id");
    filter.$or = [{ user: { $in: users } }, { refundId: rx }, ...(isValidObjectId(q) ? [{ order: q }] : [])];
  }
  await page(filter, req, res);
});

router.patch("/admin/:id", admin, financial(async (req: Request, res: Response) => {
  const { status, note = "", reference = "", method } = req.body ?? {};
  const refund = isValidObjectId(req.params.id) ? await Refund.findById(req.params.id) : null;
  if (!refund) return fail(res, 404, "Refund not found");
  if (!TRANSITIONS[refund.status]?.includes(status)) return fail(res, 409, `Cannot change ${refund.status} to ${status}`);
  const text = String(note).trim().slice(0, 500);
  const ref = String(reference).trim();
  if ((status === "Rejected" || status === "Failed") && !text) return fail(res, 400, "A reason is required");
  if (status === "Refunded" && ref.length < 4) return fail(res, 400, "Enter the gateway or transfer reference");
  if (status === "Refunded" && !REFUND_METHODS.includes(method)) return fail(res, 400, "Choose how the money was sent");
  const set: Record<string, unknown> = { status, open: status !== "Rejected" && status !== "Refunded" };
  if (status === "Refunded") { set.gatewayReference = ref; set.method = method; }
  if (status === "Processing") {
    const order = await Order.findById(refund.order);
    if (!order || !eligible(order)) return fail(res, 409, "The order is no longer eligible");
    if (order.paymentMethod === "safepay") {
      // Money that arrived after a cancellation is marked needsRefund, yet it is the charge to
      // give back: it is the one recorded on the order. Duplicate charges are still excluded.
      const payment = await Payment.findOne({ order: order._id, status: "paid", $or: [{ needsRefund: false }, { tracker: order.paymentTracker }] });
      const done = await Refund.find({ order: order._id, status: "Refunded" });
      const committed = done.reduce((n: number, x: any) => n + cents(x.amount), cents(refund.amount));
      if (!payment || payment.amount < committed) return fail(res, 409, "No verified Safepay payment covers this refund");
      set.payment = payment._id;
    }
  }
  try {
    const updated = await Refund.findOneAndUpdate(
      { _id: refund._id, status: refund.status },
      { $set: set, $push: { history: { status, note: text, by: req.user!.id, at: new Date() } } },
      { returnDocument: "after" }
    );
    if (!updated) return fail(res, 409, "This request was just changed. Reload and try again.");
    if (status === "Refunded") {
      const done = await Refund.find({ order: refund.order, status: "Refunded" });
      const total = done.reduce((n: number, r: any) => n + cents(r.amount), 0) / 100;
      const order = await Order.findById(refund.order);
      await Order.updateOne({ _id: refund.order }, { $set: { refundedAmount: total, ...(order && cents(total) >= cents(order.totalAmount) ? { refundRequired: false } : {}) } });
    }
    res.json(updated);
  } catch (error: any) {
    if (error?.code === 11000) return fail(res, 409, "That reference is already used on another refund");
    throw error;
  }
}));

export default router;
