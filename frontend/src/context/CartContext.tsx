import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext";
import { fetchCart } from "../services/cartService";
import type { Cart } from "../types";

interface CartContextValue {
  /** Total units in the signed-in user's cart (0 for guests and admins). */
  itemCount: number;
  /** Call with any cart returned by the API so the header badge updates at once. */
  publishCart: (cart: Cart | null) => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function countCartItems(cart: Cart | null | undefined): number {
  return (cart?.items ?? []).reduce((total, item) => total + (Number(item.quantity) || 0), 0);
}

/**
 * Keeps the header cart badge in sync. It re-reads the cart on sign-in and
 * whenever the route changes (covers checkout emptying the cart), and pages
 * that already hold a fresh cart push it in through `publishCart`.
 */
export function CartProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, role } = useAuth();
  const { pathname } = useLocation();
  const [count, setCount] = useState(0);
  const enabled = isAuthenticated && role !== "admin";

  const publishCart = useCallback((cart: Cart | null) => setCount(countCartItems(cart)), []);

  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    fetchCart({ signal: controller.signal })
      .then(publishCart)
      .catch(() => {
        /* The badge is a convenience; the cart page reports real errors. */
      });
    return () => controller.abort();
  }, [enabled, pathname, publishCart]);

  const value = useMemo<CartContextValue>(
    () => ({ itemCount: enabled ? count : 0, publishCart }),
    [enabled, count, publishCart],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCartContext(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCartContext must be used within a CartProvider");
  }
  return context;
}
