import { Router, Request, Response } from "express";
import { isValidObjectId, Types } from "mongoose";
import protect from "../middleware/authMiddleware";
import { seller } from "../middleware/sellerMiddleware";
import Order, { isAwaitingPayment, IOrder, IOrderSeller, OrderStatus } from "../models/Order";
import Product from "../models/Product";
import User from "../models/User";
import { sellerReviews } from "../controllers/reviewController";

import { transactional } from "../middleware/transaction";
import { sync } from "./financeRoute";

const router = Router();
router.use(protect);

const NEXT: Partial<Record<OrderStatus, OrderStatus>> = { Pending: "Processing", Processing: "Shipped", Shipped: "Delivered" };

// The parent order overrides a seller line that has fallen behind it.
const statusFor = (order: IOrder, entry?: IOrderSeller): OrderStatus => {
  if (order.status === "Delivered") return "Delivered";
  // A cancelled order still shows parcels this seller had already sent.
  if (order.status === "Cancelled") return entry?.status === "Shipped" || entry?.status === "Delivered" ? entry.status : "Cancelled";
  if (order.status === "Shipped") return entry?.status === "Delivered" ? "Delivered" : "Shipped";
  return entry?.status ?? "Pending";
};

// A seller only ever receives their own lines, never the rest of the order.
const view = (order: IOrder & { _id: unknown }, me: string) => {
  const items = order.items.filter((i) => String(i.seller) === me);
  return {
    _id: String(order._id),
    createdAt: order.createdAt,
    shippingAddress: order.shippingAddress,
    paymentMethod: order.paymentMethod ?? "cod",
    paymentStatus: order.paymentStatus,
    status: statusFor(order, order.sellers.find((s) => String(s.seller) === me)),
    items: items.map((i) => ({ product: String(i.product), name: i.name, price: i.price, quantity: i.quantity })),
    total: items.reduce((sum, i) => sum + i.price * i.quantity, 0)
  };
};

const ordersOf = async (me: string) =>
  (await Order.find({ "items.seller": me }).sort({ createdAt: -1 }).lean()).map((o) => view(o, me));

router.get("/me", async (req: Request, res: Response) => {
  const user = await User.findById(req.user!.id).select("sellerStatus storeName storeDescription storePhone storeLogo").lean();
  res.json({ ...user, _id: undefined, status: user?.sellerStatus ?? null });
});

router.post("/apply", async (req: Request, res: Response) => {
  const storeName = typeof req.body?.storeName === "string" ? req.body.storeName.trim() : "";
  if (storeName.length < 2 || storeName.length > 60) return void res.status(400).json({ message: "Store name must be 2 to 60 characters" });
  const result = await User.updateOne(
    { _id: req.user!.id, role: "user", sellerStatus: { $in: [null, "rejected"] } },
    { storeName, sellerStatus: "pending" }
  );
  if (!result.modifiedCount) return void res.status(409).json({ message: "You cannot apply again" });
  res.status(201).json({ status: "pending" });
});

router.use(seller);

router.get("/reviews", sellerReviews);

router.put("/profile", async (req: Request, res: Response) => {
  const limits = { storeName: 60, storeDescription: 500, storePhone: 20, storeLogo: 500 };
  const update: Record<string, string> = {};
  for (const [key, max] of Object.entries(limits)) {
    const value = req.body?.[key];
    if (typeof value !== "string" || value.trim().length > max) return void res.status(400).json({ message: `${key} must be up to ${max} characters` });
    update[key] = value.trim();
  }
  if (update.storeName.length < 2) return void res.status(400).json({ message: "Store name is too short" });
  if (update.storePhone && !/^[+\d][\d\s-]{6,}$/.test(update.storePhone)) return void res.status(400).json({ message: "Enter a valid phone number" });
  if (update.storeLogo && !update.storeLogo.startsWith("https://")) return void res.status(400).json({ message: "Logo must be an https image" });
  await User.updateOne({ _id: req.user!.id }, update);
  res.json(update);
});

router.get("/products", async (req: Request, res: Response) => {
  res.json({ items: await Product.find({ createdBy: req.user!.id }).sort({ createdAt: -1 }).lean() });
});

const PAGE = 10;
const day = (v: unknown, add = 0) => (v && !isNaN(Date.parse(String(v))) ? new Date(Date.parse(String(v)) + add) : null);

router.get("/orders", async (req: Request, res: Response) => {
  const { q, status } = req.query;
  const from = day(req.query.from);
  const to = day(req.query.to, 86400000);
  const needle = String(q ?? "").replace("#", "").trim().toLowerCase();
  const all = (await ordersOf(req.user!.id)).filter((o) =>
    (!needle || o._id.includes(needle)) && (!status || o.status === status) &&
    (!from || o.createdAt >= from) && (!to || o.createdAt < to));
  const page = Math.max(1, Math.floor(Number(req.query.page)) || 1);
  res.json({ items: all.slice((page - 1) * PAGE, page * PAGE), total: all.length, pages: Math.max(1, Math.ceil(all.length / PAGE)) });
});

router.get("/orders/:id", async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const me = req.user!.id;
  const order = isValidObjectId(id)
    ? await Order.findOne({ _id: id, "items.seller": me }).populate<{ user: { name: string } | null }>("user", "name").lean()
    : null;
  if (!order) return void res.status(404).json({ message: "Order not found" });
  res.json({ order: { ...view(order as never, me), customer: order.user?.name ?? "Customer" } });
});

router.get("/analytics", async (req: Request, res: Response) => {
  const me = new Types.ObjectId(req.user!.id);
  const unit = ["week", "month"].includes(String(req.query.unit)) ? String(req.query.unit) : "day";
  const from = day(req.query.from);
  const to = day(req.query.to, 86400000);
  const revenue = { $sum: { $multiply: ["$items.price", "$items.quantity"] } };
  const delivered = { $match: { state: "Delivered" } };

  const [result] = await Order.aggregate([
    { $match: { "items.seller": me, ...(from || to ? { createdAt: { ...(from ? { $gte: from } : {}), ...(to ? { $lt: to } : {}) } } : {}) } },
    { $set: { mine: { $first: { $filter: { input: "$sellers", cond: { $eq: ["$$this.seller", me] } } } } } },
    // Same rule as statusFor above.
    { $set: { state: { $switch: {
      branches: [
        { case: { $eq: ["$status", "Delivered"] }, then: "Delivered" },
        { case: { $eq: ["$status", "Cancelled"] }, then: { $cond: [{ $in: ["$mine.status", ["Shipped", "Delivered"]] }, "$mine.status", "Cancelled"] } },
        { case: { $eq: ["$status", "Shipped"] }, then: { $cond: [{ $eq: ["$mine.status", "Delivered"] }, "Delivered", "Shipped"] } }
      ],
      default: { $ifNull: ["$mine.status", "Pending"] }
    } } } },
    { $unwind: "$items" },
    { $match: { "items.seller": me } },
    { $facet: {
      trend: [delivered, { $group: { _id: { $dateTrunc: { date: "$createdAt", unit: unit as "day", startOfWeek: "monday" } }, revenue } }, { $sort: { _id: 1 } }],
      products: [delivered, { $group: { _id: "$items.product", name: { $first: "$items.name" }, units: { $sum: "$items.quantity" }, revenue } }, { $sort: { revenue: -1 } }],
      statuses: [{ $group: { _id: { order: "$_id", state: "$state" } } }, { $group: { _id: "$_id.state", count: { $sum: 1 } } }],
      summary: [delivered, { $group: { _id: null, revenue, units: { $sum: "$items.quantity" }, orders: { $addToSet: "$_id" } } }]
    } }
  ]);
  const sum = result.summary[0];
  res.json({ ...result, summary: { revenue: sum?.revenue ?? 0, units: sum?.units ?? 0, orders: sum?.orders.length ?? 0 } });
});

router.patch("/orders/:id", transactional(async (req: Request, res: Response) => {
  const me = req.user!.id;
  const id = String(req.params.id);
  const status = req.body?.status as OrderStatus;
  const order = isValidObjectId(id) ? await Order.findOne({ _id: id, "items.seller": me }).lean() : null;
  if (!order) return void res.status(404).json({ message: "Order not found" });
  if (order.status === "Cancelled" || NEXT[view(order, me).status] !== status) return void res.status(400).json({ message: "That status change is not allowed" });

  if (isAwaitingPayment(order)) return void res.status(400).json({ message: "This order has not been paid yet" });

  const updated = await Order.findOneAndUpdate(
    { _id: id, status: order.status, "sellers.seller": me },
    { $set: { "sellers.$.status": status } },
    { returnDocument: "after" }
  ).lean();
  if (!updated) return void res.status(409).json({ message: "This order was just updated. Reload and try again." });

  // The parent order only moves forward, and only as far as every seller has.
  const all = updated.sellers.map((s) => statusFor(updated, s));
  const parent: OrderStatus = all.every((s) => s === "Delivered") ? "Delivered"
    : all.every((s) => s === "Shipped" || s === "Delivered") ? "Shipped" : "Processing";
  const earlier: OrderStatus[] = parent === "Delivered" ? ["Pending", "Processing", "Shipped"]
    : parent === "Shipped" ? ["Pending", "Processing"] : ["Pending"];
  await Order.updateOne(
    { _id: id, status: { $in: earlier } },
    { $set: { status: parent }, $push: { statusHistory: { status: parent, at: new Date() } } }
  );
  // Record the earning now: its clearance period runs from this record.
  if (status === "Delivered") await sync(me);
  res.json({ status });
}));

router.get("/stats", async (req: Request, res: Response) => {
  const me = req.user!.id;
  const [products, orders] = await Promise.all([Product.find({ createdBy: me }).select("name stock").lean(), ordersOf(me)]);
  const delivered = orders.filter((o) => o.status === "Delivered");
  const sold = new Map<string, { name: string; units: number }>();
  for (const item of delivered.flatMap((o) => o.items)) {
    const row = sold.get(item.product) ?? { name: item.name, units: 0 };
    row.units += item.quantity;
    sold.set(item.product, row);
  }
  res.json({
    products: products.length,
    active: products.filter((p) => p.stock > 0).length,
    orders: orders.length,
    pending: orders.filter((o) => o.status === "Pending").length,
    completed: delivered.length,
    sales: delivered.reduce((sum, o) => sum + o.total, 0),
    lowStock: products.filter((p) => p.stock <= 5),
    best: [...sold.values()].sort((a, b) => b.units - a.units).slice(0, 5)
  });
});

export default router;
