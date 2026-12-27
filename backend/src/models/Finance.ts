import { Schema, model, models } from "mongoose";

// All money is stored as integer paisa. Rates are basis points (1000 = 10%).
export const PAYOUT_METHODS = ["Bank transfer", "Mobile wallet", "Cash", "Cheque"] as const;
export const PAYOUT_NEXT: Record<string, string[]> = {
  Requested: ["Under Review", "Approved", "Rejected"],
  "Under Review": ["Approved", "Rejected"],
  Approved: ["Processing", "Rejected"],
  Processing: ["Paid", "Failed"],
  Failed: ["Processing", "Rejected"]
};

const commission = new Schema({
  order: { type: Schema.Types.ObjectId, ref: "Order", required: true },
  seller: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  rateBps: { type: Number, required: true },
  gross: { type: Number, required: true },
  // Optional, so records written before these fields existed stay valid.
  clearanceDays: Number,
  cashConfirmedAt: Date,
  cashConfirmedBy: { type: Schema.Types.ObjectId, ref: "User" }
}, { timestamps: true });
commission.index({ order: 1, seller: 1 }, { unique: true });

const payout = new Schema({
  // Set when marked Paid under the balance check. Paid payouts without it predate that check.
  balanceChecked: Boolean,
  payoutId: { type: String, required: true, unique: true },
  seller: { type: Schema.Types.ObjectId, ref: "User", required: true },
  amount: { type: Number, required: true, min: 1 },
  status: { type: String, default: "Requested" },
  // True until Paid or Rejected: one open payout per seller, so balances cannot be spent twice.
  open: { type: Boolean, default: true },
  method: String,
  // Snapshot of where to send the money, taken when the request is made.
  account: { provider: String, title: String, number: String },
  reference: String,
  history: [{ _id: false, status: String, note: String, by: { type: Schema.Types.ObjectId, ref: "User" }, at: Date }]
}, { timestamps: true });
payout.index({ seller: 1, createdAt: -1 });
// Named, so it can sit beside the plain seller_1 index that older databases already have.
payout.index({ seller: 1 }, { name: "one_open_payout_per_seller", unique: true, partialFilterExpression: { open: true } });
payout.index({ reference: 1 }, { unique: true, partialFilterExpression: { reference: { $type: "string" } } });

const settings = new Schema({
  _id: { type: String, default: "platform" },
  rateBps: { type: Number, default: 1000 },
  sellerRates: { type: Map, of: Number, default: {} },
  minPayout: { type: Number, default: 0 },
  maxPayout: { type: Number, default: 0 },
  clearanceDays: { type: Number, default: 7 },
  lockVersion: Number
});

const account = new Schema({
  seller: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
  provider: { type: String, required: true, maxlength: 60 },
  title: { type: String, required: true, maxlength: 80 },
  number: { type: String, required: true, maxlength: 34 }
});

export const PayoutAccount = models.PayoutAccount || model("PayoutAccount", account);
export const Commission = models.Commission || model("Commission", commission);
export const Payout = models.Payout || model("Payout", payout);
export const Settings = models.Settings || model("Settings", settings);
