import mongoose, { Schema, Types } from "mongoose";

export const REVIEW_STATUSES = ["pending", "approved", "rejected"] as const;
export interface IReview {
  product: Types.ObjectId;
  user: Types.ObjectId;
  order: Types.ObjectId;
  rating: number;
  comment: string;
  status: (typeof REVIEW_STATUSES)[number];
  createdAt: Date;
  updatedAt: Date;
}

const reviewSchema = new Schema<IReview>(
  {
    product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    order: { type: Schema.Types.ObjectId, ref: "Order", required: true },
    rating: { type: Number, required: true, min: 1, max: 5, validate: Number.isInteger },
    comment: { type: String, required: true, trim: true, minlength: 3, maxlength: 1000 },
    status: { type: String, enum: REVIEW_STATUSES, default: "approved" }
  },
  { timestamps: true }
);
// One review per customer per product, enforced even for simultaneous requests.
reviewSchema.index({ product: 1, user: 1 }, { unique: true });
reviewSchema.index({ status: 1, createdAt: -1 });

export default mongoose.model<IReview>("Review", reviewSchema);
