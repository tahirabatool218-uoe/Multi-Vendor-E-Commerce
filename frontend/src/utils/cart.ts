import type { Cart, CartItem, CartSummaryResult, SellerGroup } from "../types";

/** Safe accessor: the cart (or its items) may be null before/after the API call. */
export function getCartItems(cart: Cart | null | undefined): CartItem[] {
  return Array.isArray(cart?.items) ? cart.items : [];
}

/**
 * Returns why a cart line can't currently be ordered, or null if it's fine.
 * - unavailable: the product was deleted (the API populates it as null)
 * - out:         the product has no stock left
 * - stock:       the requested quantity exceeds what's left
 */
export function getItemIssue(item: CartItem): { key: "unavailable" | "out" | "stock"; message: string } | null {
  const product = item?.product;
  if (!product || typeof product !== "object") {
    return { key: "unavailable", message: "This product is no longer available." };
  }
  const stock = Number(product.stock);
  if (!Number.isFinite(stock) || stock <= 0) {
    return { key: "out", message: "This product is out of stock." };
  }
  if (item.quantity > stock) {
    return {
      key: "stock",
      message: `Only ${stock} left in stock. Lower the quantity to continue.`,
    };
  }
  return null;
}

export function getLineTotal(price: number | string | undefined, quantity: number): number {
  return Math.round(Number(price) * Number(quantity) * 100) / 100;
}

export const FALLBACK_SELLER_NAME = "Marketplace seller";

function sellerOf(item: CartItem): { id: string; name: string } {
  const seller = item.product?.createdBy;
  return seller && typeof seller === "object"
    ? { id: seller._id, name: (seller as { storeName?: string }).storeName || seller.name }
    : { id: "unknown", name: FALLBACK_SELLER_NAME };
}

/** Lines grouped by seller, with the money taken from the server's summary. */
export function summarizeCart(cart: Cart | null): CartSummaryResult {
  const items = getCartItems(cart);
  const groups = new Map<string, SellerGroup>();
  let issueCount = 0;

  for (const item of items) {
    if (getItemIssue(item)) issueCount += 1;
    const { id, name } = sellerOf(item);
    const group = groups.get(id) ?? { id, name, subtotal: 0, items: [] };
    group.items.push(item);
    group.subtotal = Math.round((group.subtotal + getLineTotal(item.product?.price ?? 0, item.quantity)) * 100) / 100;
    groups.set(id, group);
  }

  return {
    items,
    itemCount: cart?.summary?.itemCount ?? 0,
    subtotal: cart?.summary?.subtotal ?? 0,
    shippingFee: cart?.summary?.shippingFee ?? 0,
    total: cart?.summary?.total ?? 0,
    sellers: [...groups.values()],
    issueCount,
    isEmpty: items.length === 0,
    canCheckout: items.length > 0 && issueCount === 0 && Boolean(cart?.summary),
  };
}
