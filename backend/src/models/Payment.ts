import mongoose, { HydratedDocument, Model, Schema, Types } from "mongoose";

export const PAYMENT_RECORD_STATUSES = ["created", "paid", "failed"] as const;

// One document per checkout attempt. An order can have several.
export interface IPayment {
  order: Types.ObjectId;
  user: Types.ObjectId;
  provider: "safepay";
  tracker: string;
  // Lowest denomination, exactly as sent to Safepay.
  amount: number;
  currency: string;
  status: (typeof PAYMENT_RECORD_STATUSES)[number];
  // Money arrived that the order cannot use (cancelled or already paid).
  needsRefund: boolean;
  failureReason?: string;
  // Webhook event ids already handled.
  eventIds: string[];
  paidAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type PaymentDocument = HydratedDocument<IPayment>;

const paymentSchema = new Schema<IPayment>(
  {
    order: { type: Schema.Types.ObjectId, ref: "Order", required: true, index: true },
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    provider: { type: String, enum: ["safepay"], default: "safepay" },
    tracker: { type: String, required: true, unique: true },
    amount: { type: Number, required: true, min: 1 },
    currency: { type: String, required: true },
    status: { type: String, enum: PAYMENT_RECORD_STATUSES, default: "created" },
    needsRefund: { type: Boolean, default: false },
    failureReason: { type: String },
    eventIds: [{ type: String }],
    paidAt: { type: Date }
  },
  { timestamps: true }
);

const Payment: Model<IPayment> = mongoose.model<IPayment>("Payment", paymentSchema);

export default Payment;
