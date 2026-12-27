import { Schema, model, models } from "mongoose";

export const REFUND_STATUSES = ["Requested", "Under Review", "Approved", "Rejected", "Processing", "Refunded", "Failed"] as const;
export const REFUND_REASONS = ["Damaged item", "Wrong item", "Not as described", "Never received", "Cancelled order", "Other"] as const;
export const REFUND_METHODS = ["Safepay dashboard", "Bank transfer", "Cash", "Mobile wallet"] as const;
export const TRANSITIONS: Record<string, string[]> = {
  Requested: ["Under Review", "Approved", "Rejected"],
  "Under Review": ["Approved", "Rejected"],
  Approved: ["Processing"],
  Processing: ["Refunded", "Failed"],
  Failed: ["Processing", "Rejected"]
};

const schema = new Schema({
  refundId: { type: String, required: true, unique: true },
  order: { type: Schema.Types.ObjectId, ref: "Order", required: true },
  user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  payment: { type: Schema.Types.ObjectId, ref: "Payment" },
  items: [{ _id: false, product: { type: Schema.Types.ObjectId, ref: "Product" }, name: String, price: Number, quantity: Number }],
  amount: { type: Number, required: true, min: 0.01 },
  reason: { type: String, enum: REFUND_REASONS, required: true },
  details: { type: String, maxlength: 1000 },
  status: { type: String, enum: REFUND_STATUSES, default: "Requested" },
  // True until Rejected or Refunded: allows one open request per order.
  open: { type: Boolean, default: true },
  gatewayReference: { type: String },
  method: { type: String, enum: REFUND_METHODS },
  history: [{ _id: false, status: String, note: String, by: { type: Schema.Types.ObjectId, ref: "User" }, at: Date }]
}, { timestamps: true });

schema.index({ order: 1, createdAt: -1 });
schema.index({ order: 1 }, { name: "one_open_refund_per_order", unique: true, partialFilterExpression: { open: true } });
schema.index({ gatewayReference: 1 }, { unique: true, partialFilterExpression: { gatewayReference: { $type: "string" } } });

export default models.Refund || model("Refund", schema);
