import type { Request, Response } from "express";
import { isValidObjectId, Types } from "mongoose";
import Order from "../models/Order";
import Product from "../models/Product";
import Review, { REVIEW_STATUSES } from "../models/Review";
import { isVisible } from "../utils/visibility";

const SIZE = 10;
const pageOf = (v: unknown) => Math.max(1, Math.floor(Number(v)) || 1);
const fail = (res: Response, code: number, message: string) => void res.status(code).json({ message });

const summary = async (product: Types.ObjectId) => {
  const [s] = await Review.aggregate<{ avg: number; n: number }>([
    { $match: { product, status: "approved" } },
    { $group: { _id: null, avg: { $avg: "$rating" }, n: { $sum: 1 } } }
  ]);
  return { rating: s ? Math.round(s.avg * 100) / 100 : 0, reviewCount: s?.n ?? 0 };
};

// Recalculated from the reviews (never incremented), and repeated if another
// moderation changed them in the meantime.
const syncRating = async (product: Types.ObjectId) => {
  let next = await summary(product);
  for (;;) {
    await Product.updateOne({ _id: product }, { $set: next }, { timestamps: false });
    const check = await summary(product);
    if (check.rating === next.rating && check.reviewCount === next.reviewCount) return;
    next = check;
  }
};

// A purchase counts once the whole order, or this item's seller parcel, is delivered.
const deliveredOrder = async (user: string, product: string) => {
  const orders = await Order.find({ user, "items.product": product, status: { $ne: "Cancelled" } }).lean();
  return orders.find(
    (o) =>
      o.status === "Delivered" ||
      o.items.some(
        (i) =>
          String(i.product) === product &&
          i.seller &&
          o.sellers.some((s) => String(s.seller) === String(i.seller) && s.status === "Delivered")
      )
  );
};

// Reviews saved while approval was required are published once, at startup.
export const publishPending = async () => {
  const products = await Review.find({ status: "pending" }).distinct("product");
  await Review.updateMany({ status: "pending" }, { status: "approved" });
  for (const product of products) await syncRating(product);
};

export const productReviews = async (req: Request, res: Response) => {
  const id = String(req.params.id);
  if (!isValidObjectId(id) || !(await isVisible(id))) return fail(res, 404, "Product not found");
  const filter = { product: id, status: "approved" as const };
  const page = pageOf(req.query.page);
  const total = await Review.countDocuments(filter);
  const items = await Review.find(filter)
    .select("rating comment createdAt user")
    .populate("user", "name -_id")
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * SIZE)
    .limit(SIZE);
  const groups = await Review.aggregate<{ _id: number; n: number }>([
    { $match: { product: new Types.ObjectId(id), status: "approved" } },
    { $group: { _id: "$rating", n: { $sum: 1 } } }
  ]);
  const breakdown = [5, 4, 3, 2, 1].map((stars) => ({ stars, count: groups.find((g) => g._id === stars)?.n ?? 0 }));
  res.json({ items, total, pages: Math.max(1, Math.ceil(total / SIZE)), breakdown });
};

const eligibility = async (user: string, id: string) => {
  const product = isValidObjectId(id) && (await isVisible(id)) ? await Product.findById(id).select("createdBy") : null;
  if (!product) return { code: 404, message: "Product not found" };
  if (await Review.exists({ product: id, user })) return { code: 409, message: "You have already reviewed this product" };
  if (String(product.createdBy) === user) return { code: 403, message: "You cannot review your own product" };
  const order = await deliveredOrder(user, id);
  if (!order) return { code: 403, message: "You can review this product after your order for it has been delivered" };
  return { code: 200, message: "", order: order._id };
};

export const myProductReview = async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const result = await eligibility(req.user!.id, id);
  if (result.code === 404) return fail(res, 404, result.message);
  const review = await Review.findOne({ product: id, user: req.user!.id }).select("rating comment status createdAt");
  res.json({ review, canReview: result.code === 200, reason: result.message });
};

export const createReview = async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const { rating, comment } = req.body ?? {};
  if (typeof rating !== "number" || !Number.isInteger(rating) || rating < 1 || rating > 5)
    return fail(res, 400, "Rating must be a whole number from 1 to 5");
  const text = typeof comment === "string" ? comment.trim() : "";
  if (text.length < 3 || text.length > 1000) return fail(res, 400, "Comment must be 3 to 1000 characters");

  const result = await eligibility(req.user!.id, id);
  if (result.code !== 200) return fail(res, result.code, result.message);
  try {
    const review = await Review.create({ product: id, user: req.user!.id, order: result.order, rating, comment: text });
    await syncRating(review.product);
    res.status(201).json({ message: "Thank you! Your review is now published.", review });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return fail(res, 409, "You have already reviewed this product");
    throw error;
  }
};

// Customers change only their own review. Editing never un-hides it.
export const updateMyReview = async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const { rating, comment } = req.body ?? {};
  if (typeof rating !== "number" || !Number.isInteger(rating) || rating < 1 || rating > 5)
    return fail(res, 400, "Rating must be a whole number from 1 to 5");
  const text = typeof comment === "string" ? comment.trim() : "";
  if (text.length < 3 || text.length > 1000) return fail(res, 400, "Comment must be 3 to 1000 characters");
  const review = isValidObjectId(id)
    ? await Review.findOneAndUpdate({ _id: id, user: req.user!.id }, { rating, comment: text }, { returnDocument: "after" })
    : null;
  if (!review) return fail(res, 404, "Review not found");
  await syncRating(review.product);
  res.json({ message: "Review updated", review });
};

export const deleteMyReview = async (req: Request, res: Response) => {
  const id = String(req.params.id);
  // A hidden review stays, so deleting and reposting cannot get round moderation.
  const review = isValidObjectId(id)
    ? await Review.findOneAndDelete({ _id: id, user: req.user!.id, status: { $ne: "rejected" } })
    : null;
  if (!review) return fail(res, 404, "Review not found or hidden by admin");
  await syncRating(review.product);
  res.json({ message: "Review deleted" });
};

// Published reviews of this seller's own products (no customer emails).
export const sellerReviews = async (req: Request, res: Response) => {
  const mine = await Product.find({ createdBy: req.user!.id }).distinct("_id");
  const items = await Review.find({ product: { $in: mine }, status: "approved" })
    .select("rating comment createdAt product user")
    .populate("product", "name")
    .populate("user", "name -_id")
    .sort({ createdAt: -1 })
    .limit(100);
  res.json({ items });
};

export const myReviews = async (req: Request, res: Response) => {
  const items = await Review.find({ user: req.user!.id }).populate("product", "name").sort({ createdAt: -1 });
  res.json({ items });
};

export const adminReviews = async (req: Request, res: Response) => {
  const status = REVIEW_STATUSES.find((s) => s === req.query.status);
  const product = String(req.query.product ?? "");
  const filter = { ...(status && { status }), ...(isValidObjectId(product) && { product }) };
  const page = pageOf(req.query.page);
  const total = await Review.countDocuments(filter);
  const items = await Review.find(filter)
    .populate("product", "name")
    .populate("user", "name email")
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * SIZE)
    .limit(SIZE);
  res.json({ items, total, pages: Math.max(1, Math.ceil(total / SIZE)) });
};

export const moderateReview = async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const status = req.body?.status;
  if (status !== "approved" && status !== "rejected") return fail(res, 400, "Status must be approved or rejected");
  const review = isValidObjectId(id) ? await Review.findByIdAndUpdate(id, { status }, { returnDocument: "after" }) : null;
  if (!review) return fail(res, 404, "Review not found");
  await syncRating(review.product);
  res.json({ review });
};

export const deleteReview = async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const review = isValidObjectId(id) ? await Review.findByIdAndDelete(id) : null;
  if (!review) return fail(res, 404, "Review not found");
  await syncRating(review.product);
  res.json({ message: "Review deleted" });
};
