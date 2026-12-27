import mongoose, { HydratedDocument, Model, Schema, Types } from "mongoose";

export const ORDER_STATUSES = [
  "Pending",
  "Processing",
  "Shipped",
  "Delivered",
  "Cancelled"
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const isOrderStatus = (value: unknown): value is OrderStatus =>
  ORDER_STATUSES.some((status) => status === value);

// Statuses from which a customer may cancel. Stock is still with the seller.
export const CANCELLABLE_STATUSES: OrderStatus[] = ["Pending"];
// Cancelling from these returns the units to stock; shipped goods do not return.
export const RESTOCKABLE_STATUSES: OrderStatus[] = ["Pending", "Processing"];

export const PAYMENT_METHODS = ["cod", "safepay"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const PAYMENT_STATUSES = ["pending", "paid", "failed"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

// Online orders are not fulfilled until the money has arrived.
export const isAwaitingPayment = (order: { paymentMethod?: string; paymentStatus?: string }): boolean =>
  order.paymentMethod === "safepay" && order.paymentStatus !== "paid";

export interface IOrderSeller {
  seller?: Types.ObjectId;
  sellerName: string;
  subtotal: number;
  shippingFee: number;
  status?: OrderStatus;
}

export interface IOrderItem {
  product: Types.ObjectId;
  name: string;
  price: number;
  quantity: number;
  // Snapshots taken at checkout. Absent on orders placed before Phase 3.
  seller?: Types.ObjectId;
  sellerName?: string;
  image?: string;
}

export interface IOrder {
  user: Types.ObjectId;
  items: IOrderItem[];
  totalAmount: number;
  shippingAddress: string;
  status: OrderStatus;
  sellers: IOrderSeller[];
  subtotal?: number;
  shippingFee?: number;
  paymentMethod: PaymentMethod;
  // Online payments only; absent on cash on delivery orders.
  paymentStatus?: PaymentStatus;
  paidAt?: Date;
  paymentTracker?: string;
  refundRequired?: boolean;
  refundedAmount?: number;
  statusHistory: { status: OrderStatus; at: Date }[];
  stockRestored: boolean;
  idempotencyKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type OrderDocument = HydratedDocument<IOrder>;

const orderSchema = new Schema<IOrder>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    items: [
      {
        product: {
          type: Schema.Types.ObjectId,
          ref: "Product",
          required: true
        },

        name: {
          type: String,
          required: true
        },

        price: {
          type: Number,
          required: true,
          min: 0
        },

        quantity: {
          type: Number,
          required: true,
          min: 1
        },

        seller: { type: Schema.Types.ObjectId, ref: "User" },
        sellerName: { type: String },
        image: { type: String }
      }
    ],

    sellers: [
      {
        _id: false,
        seller: { type: Schema.Types.ObjectId, ref: "User" },
        sellerName: { type: String, required: true },
        subtotal: { type: Number, required: true, min: 0 },
        shippingFee: { type: Number, required: true, min: 0 },
        status: { type: String, enum: ORDER_STATUSES }
      }
    ],

    subtotal: { type: Number, min: 0 },
    shippingFee: { type: Number, min: 0 },

    paymentMethod: { type: String, enum: PAYMENT_METHODS, default: "cod" },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES },
    paidAt: { type: Date },
    paymentTracker: { type: String },
    refundRequired: { type: Boolean },
    refundedAmount: { type: Number, min: 0 },

    statusHistory: [
      {
        _id: false,
        status: { type: String, enum: ORDER_STATUSES, required: true },
        at: { type: Date, required: true }
      }
    ],

    stockRestored: { type: Boolean, default: false },
    idempotencyKey: { type: String },

    totalAmount: {
      type: Number,
      required: true,
      min: 0
    },

    shippingAddress: {
      type: String,
      required: true,
      trim: true
    },

    status: {
      type: String,
      enum: ORDER_STATUSES,
      default: "Pending"
    }
  },
  {
    timestamps: true
  }
);

// One order per checkout attempt, even if the request is sent twice.
orderSchema.index(
  { user: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } }
);

orderSchema.index({ "items.seller": 1, createdAt: -1 });
const Order: Model<IOrder> = mongoose.model<IOrder>("Order", orderSchema);

export default Order;
