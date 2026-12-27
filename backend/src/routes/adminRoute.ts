import { Router, Request, Response } from "express";
import { isValidObjectId } from "mongoose";
import protect from "../middleware/authMiddleware";
import admin from "../middleware/adminMiddleware";
import Order from "../models/Order";
import Product from "../models/Product";
import User from "../models/User";
import { adminReviews, deleteReview, moderateReview } from "../controllers/reviewController";

const router = Router();
router.use(protect, admin);
router.get("/reviews", adminReviews);
router.patch("/reviews/:id", moderateReview);
router.delete("/reviews/:id", deleteReview);
const esc = (v: unknown) => String(v ?? "").trim().slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const pageOf = (v: unknown) => Math.max(1, Math.floor(Number(v)) || 1);
const SIZE = 10;

router.get("/products", async (req: Request, res: Response) => {
  const { q, category, min, max, stock } = req.query;
  const filter: Record<string, unknown> = {};
  if (q) filter.name = { $regex: esc(q), $options: "i" };
  if (category) filter.category = String(category);
  const price: Record<string, number> = {};
  if (min && Number.isFinite(Number(min))) price.$gte = Number(min);
  if (max && Number.isFinite(Number(max))) price.$lte = Number(max);
  if (Object.keys(price).length) filter.price = price;
  if (stock === "out") filter.stock = 0;
  if (stock === "low") filter.stock = { $gt: 0, $lte: 5 };
  if (stock === "in") filter.stock = { $gt: 0 };
  const total = await Product.countDocuments(filter);
  const items = await Product.find(filter).sort({ createdAt: -1, _id: -1 }).skip((pageOf(req.query.page) - 1) * SIZE).limit(SIZE);
  res.json({ items, total, pages: Math.max(1, Math.ceil(total / SIZE)) });
});

router.get("/orders", async (req: Request, res: Response) => {
  const { q, status, from, to } = req.query;
  const filter: Record<string, unknown> = {};
  if (status) filter.status = String(status);
  const created: Record<string, Date> = {};
  if (from && !isNaN(Date.parse(String(from)))) created.$gte = new Date(String(from));
  if (to && !isNaN(Date.parse(String(to)))) created.$lt = new Date(Date.parse(String(to)) + 86400000);
  if (Object.keys(created).length) filter.createdAt = created;
  if (q) {
    const text = String(q).trim();
    const match = { $regex: esc(q), $options: "i" };
    const users = await User.find({ $or: [{ name: match }, { email: match }] }).distinct("_id");
    filter.$or = [{ user: { $in: users } }, ...(isValidObjectId(text) ? [{ _id: text }] : [])];
  }
  const total = await Order.countDocuments(filter);
  const items = await Order.find(filter).populate("user", "name email").sort({ createdAt: -1, _id: -1 })
    .skip((pageOf(req.query.page) - 1) * SIZE).limit(SIZE);
  res.json({ items, total, pages: Math.max(1, Math.ceil(total / SIZE)) });
});

router.get("/orders/:id", async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const order = isValidObjectId(id) ? await Order.findById(id).populate("user", "name email phone") : null;
  if (!order) return void res.status(404).json({ message: "Order not found" });
  res.json({ order });
});

const SAFE = "name email phone createdAt";

router.get("/stats", async (_req: Request, res: Response) => {
  const [products, customers, sellers, orders, recentOrders, recentProducts] = await Promise.all([
    Product.countDocuments(),
    User.countDocuments({ role: "user" }),
    Product.distinct("createdBy"),
    Order.find().select("status totalAmount createdAt").lean(),
    Order.find().sort({ createdAt: -1 }).limit(5).select("status totalAmount createdAt").lean(),
    Product.find().sort({ updatedAt: -1 }).limit(5).select("name stock updatedAt").lean()
  ]);
  const byStatus: Record<string, number> = {};
  let revenue = 0;
  for (const o of orders) {
    byStatus[o.status] = (byStatus[o.status] ?? 0) + 1;
    // Revenue counts Delivered orders only (cash on delivery has been collected).
    if (o.status === "Delivered") revenue += o.totalAmount;
  }
  const monthly: Record<string, number> = {};
  for (const o of orders) {
    if (o.status !== "Delivered") continue;
    const month = new Date(o.createdAt!).toISOString().slice(0, 7);
    monthly[month] = (monthly[month] ?? 0) + o.totalAmount;
  }
  res.json({ monthly, products, customers, sellers: sellers.length, orders: orders.length, revenue, byStatus, recentOrders, recentProducts });
});

router.get("/customers", async (req: Request, res: Response) => {
  const match = { $regex: esc(req.query.q), $options: "i" };
  const filter = { role: "user" as const, ...(req.query.q ? { $or: [{ name: match }, { email: match }] } : {}) };
  const total = await User.countDocuments(filter);
  const items = await User.find(filter).select(SAFE).sort({ createdAt: -1, _id: -1 })
    .skip((pageOf(req.query.page) - 1) * SIZE).limit(SIZE).lean();
  res.json({ items, total, pages: Math.max(1, Math.ceil(total / SIZE)) });
});

router.get("/customers/:id", async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const customer = isValidObjectId(id)
    ? await User.findOne({ _id: id, role: "user" }).select(SAFE + " addresses").lean()
    : null;
  if (!customer) {
    res.status(404).json({ message: "Customer not found" });
    return;
  }
  const orders = await Order.find({ user: id }).sort({ createdAt: -1 }).select("status totalAmount createdAt").lean();
  res.json({ customer, orders });
});

router.get("/sellers", async (req: Request, res: Response) => {
  const match = { $regex: esc(req.query.q), $options: "i" };
  const users = await User.find({
    sellerStatus: req.query.status ? (String(req.query.status) as "approved") : { $exists: true },
    ...(req.query.q ? { $or: [{ name: match }, { email: match }, { storeName: match }] } : {})
  }).select("name email storeName sellerStatus").lean();
  const items = await Promise.all(users.map(async (u) => ({
    ...u,
    products: await Product.countDocuments({ createdBy: u._id }),
    orders: await Order.countDocuments({ "items.seller": u._id })
  })));
  res.json({ items });
});

router.get("/sellers/:id", async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const profile = isValidObjectId(id)
    ? await User.findOne({ _id: id, sellerStatus: { $exists: true } }).select("name email storeName storeDescription storePhone sellerStatus createdAt").lean()
    : null;
  if (!profile) return void res.status(404).json({ message: "Seller not found" });
  const [products, orders] = await Promise.all([
    Product.find({ createdBy: id }).select("name price stock published").sort({ createdAt: -1 }).lean(),
    Order.find({ "items.seller": id }).select("items status sellers").lean()
  ]);
  let revenue = 0;
  let units = 0;
  for (const o of orders) {
    const done = o.status === "Delivered" || o.sellers.some((s) => String(s.seller) === id && s.status === "Delivered");
    if (!done) continue;
    for (const i of o.items.filter((i) => String(i.seller) === id)) { revenue += i.price * i.quantity; units += i.quantity; }
  }
  res.json({ profile, products, performance: { orders: orders.length, units, revenue } });
});

router.patch("/sellers/:id", async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const status = req.body?.status;
  if (!["approved", "rejected", "suspended"].includes(status)) return void res.status(400).json({ message: "Invalid status" });
  const user = isValidObjectId(id)
    ? await User.findOneAndUpdate({ _id: id, sellerStatus: { $exists: true } }, { sellerStatus: status }, { returnDocument: "after" })
    : null;
  if (!user) return void res.status(404).json({ message: "Seller not found" });
  res.json({ status: user.sellerStatus });
});

export default router;
