import type { ApiResponse, CheckoutFormState, Order, OrderStatus } from "../types";
import api from "./api";

export type OrderRequestOptions = { signal?: AbortSignal };

// GET /orders/my-orders -> { count, orders: [...] }
export async function fetchMyOrders({ signal }: OrderRequestOptions = {}): Promise<Order[]> {
  const { data } = await api.get<ApiResponse<{ count: number; orders: Order[] }>>("/orders/my-orders", { signal });
  return Array.isArray(data?.orders) ? data.orders : [];
}

// GET /orders/:id -> { order }
export async function fetchOrderById(id: string, { signal }: OrderRequestOptions = {}): Promise<Order | null> {
  const { data } = await api.get<ApiResponse<{ order: Order }>>(`/orders/${encodeURIComponent(id)}`, { signal });
  return data?.order ?? null;
}

export interface CreateOrderPayload {
  /** Use a saved address, or send a new one in `shipping`. */
  addressId?: string;
  shipping?: CheckoutFormState;
  saveAddress?: boolean;
  paymentMethod: "cod" | "safepay";
  /** Sending the same key twice returns the first order instead of a second. */
  idempotencyKey: string;
  /** The total the customer saw; the server rejects the order if it differs. */
  expectedTotal: number;
}

// POST /orders -> { message, order }
// The order is built server-side from the user's cart, which is then emptied.
export async function createOrder(payload: CreateOrderPayload): Promise<Order | null> {
  const { data } = await api.post<ApiResponse<{ order: Order }>>("/orders", payload);
  return data?.order ?? null;
}

// POST /orders/:id/cancel -> { message, order }
export async function cancelOrder(id: string): Promise<Order | null> {
  const { data } = await api.post<ApiResponse<{ order: Order }>>(`/orders/${encodeURIComponent(id)}/cancel`);
  return data?.order ?? null;
}

// PUT /orders/:id/status (Admin) -> { message, order }
export async function updateOrderStatus(id: string, status: OrderStatus): Promise<Order | null> {
  const { data } = await api.put<ApiResponse<{ order: Order }>>(`/orders/${encodeURIComponent(id)}/status`, { status });
  return data?.order ?? null;
}
