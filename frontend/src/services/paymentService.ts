import type { Order } from "../types";
import api from "./api";

// The server may make two calls to Safepay before answering.
const TIMEOUT = 40000;

// GET /payments/config -> { safepay }
export async function fetchPaymentConfig(signal?: AbortSignal): Promise<{ safepay: boolean }> {
  const { data } = await api.get<{ safepay: boolean }>("/payments/config", { signal });
  return { safepay: data?.safepay === true };
}

// POST /payments/safepay/orders/:id/session -> { url }
export async function startSafepayCheckout(orderId: string): Promise<void> {
  const { data } = await api.post<{ url: string }>(
    `/payments/safepay/orders/${encodeURIComponent(orderId)}/session`,
    undefined,
    { timeout: TIMEOUT },
  );
  window.location.assign(data.url);
}

export type VerifiedPayment = {
  /** False when Safepay could not be asked. */
  checked: boolean;
  order: Pick<Order, "_id" | "status" | "paymentStatus" | "refundRequired" | "totalAmount">;
};

// POST /payments/safepay/orders/:id/verify
export async function verifyPayment(orderId: string): Promise<VerifiedPayment> {
  const { data } = await api.post<VerifiedPayment>(
    `/payments/safepay/orders/${encodeURIComponent(orderId)}/verify`,
    undefined,
    { timeout: TIMEOUT },
  );
  return data;
}
