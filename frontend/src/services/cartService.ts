import type { ApiResponse, Cart, PriceSummary } from "../types";
import api from "./api";

export type CartRequestOptions = { signal?: AbortSignal };

// Every cart endpoint answers with { cart } (items[].product is populated,
// except DELETE /cart which returns the emptied cart).
type CartPayload = { cart: Cart | null; summary?: PriceSummary; removedCount?: number };
const unwrapCart = (data: ApiResponse<CartPayload>): Cart | null =>
  data.cart ? { ...data.cart, summary: data.summary, removedCount: data.removedCount } : null;

// GET /cart -> { cart: { items: [...] } }
export async function fetchCart({ signal }: CartRequestOptions = {}): Promise<Cart | null> {
  const { data } = await api.get<ApiResponse<CartPayload>>("/cart", { signal });
  return unwrapCart(data);
}

// POST /cart { productId, quantity } -> { message, cart }
// The backend adds `quantity` to any existing line and enforces stock.
export async function addToCart({ productId, quantity }: { productId: string; quantity: number }): Promise<Cart | null> {
  const { data } = await api.post<ApiResponse<CartPayload>>("/cart", { productId, quantity });
  return unwrapCart(data);
}

// PUT /cart/:productId { quantity } -> { message, cart }  (sets the quantity)
export async function updateCartItem(productId: string, quantity: number): Promise<Cart | null> {
  const { data } = await api.put<ApiResponse<CartPayload>>(`/cart/${encodeURIComponent(productId)}`, { quantity });
  return unwrapCart(data);
}

// DELETE /cart/:productId -> { message, cart }
export async function removeCartItem(productId: string): Promise<Cart | null> {
  const { data } = await api.delete<ApiResponse<CartPayload>>(`/cart/${encodeURIComponent(productId)}`);
  return unwrapCart(data);
}

// DELETE /cart -> { message, cart }
export async function clearCart(): Promise<Cart | null> {
  const { data } = await api.delete<ApiResponse<CartPayload>>("/cart");
  return unwrapCart(data);
}
