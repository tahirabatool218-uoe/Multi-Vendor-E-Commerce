import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useCartContext } from "../../context/CartContext";
import { useToast } from "../../context/ToastContext";
import { addToCart } from "../../services/cartService";
import type { Product } from "../../types";
import { getApiErrorMessage } from "../../utils/errors";
import { CartIcon } from "../ui/Icons";

/**
 * One-click "add 1 to cart" shown on product cards. Guests are sent to log in
 * and returned to the page they were on. Hidden for admins (who have no cart
 * in the header) and for products that are out of stock.
 */
export default function QuickAddButton({ product }: { product: Product }) {
  const { isAuthenticated, role } = useAuth();
  const { publishCart } = useCartContext();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [busy, setBusy] = useState(false);

  if (role === "admin" || !product._id || !(Number(product.stock) > 0)) return null;

  async function handleClick() {
    if (!isAuthenticated) {
      navigate("/login", { state: { from: location } });
      return;
    }

    setBusy(true);
    try {
      const cart = await addToCart({ productId: product._id ?? "", quantity: 1 });
      publishCart(cart);
      toast({ tone: "success", title: "Added to your cart", message: product.name });
    } catch (error) {
      toast({
        tone: "error",
        title: "Couldn't add to cart",
        message: getApiErrorMessage(error, "Please try again."),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      className="quick-add"
      onClick={handleClick}
      disabled={busy}
      aria-busy={busy}
      aria-label={`Add ${product.name} to cart`}
    >
      <CartIcon size={18} />
      <span className="quick-add__label">{busy ? "Adding…" : "Add"}</span>
    </button>
  );
}
