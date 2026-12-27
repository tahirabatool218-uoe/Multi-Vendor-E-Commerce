import type { Order } from "../types";

type PaymentFields = Pick<Order, "paymentMethod" | "paymentStatus" | "refundRequired" | "status">;

export function paymentMethodLabel(method: string | undefined): string {
  if (method === "safepay") return "Online payment (Safepay)";
  return method === "cod" ? "Cash on Delivery" : "Not recorded";
}

/** Cash on delivery has no online payment state; it is collected on delivery. */
export function paymentStatusLabel(order: PaymentFields): string {
  if (order.paymentMethod === "cod") return order.status === "Delivered" ? "Cash due on delivery" : "";
  if (order.paymentMethod !== "safepay") return "";
  if (order.refundRequired || (order.paymentStatus === "paid" && order.status === "Cancelled")) return "Refund required";
  if (order.paymentStatus === "paid") return "Paid";
  if (order.status === "Cancelled") return "Not paid";
  return order.paymentStatus === "failed" ? "Payment failed" : "Awaiting payment";
}

export function canPayNow(order: PaymentFields): boolean {
  return order.paymentMethod === "safepay" && order.paymentStatus !== "paid" && order.status !== "Cancelled";
}
