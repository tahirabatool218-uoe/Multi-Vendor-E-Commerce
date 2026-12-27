import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import useCart from "../hooks/useCart";
import useProfile from "../hooks/useProfile";
import useDocumentTitle from "../hooks/useDocumentTitle";
import { fetchCart } from "../services/cartService";
import { createOrder } from "../services/orderService";
import { fetchPaymentConfig, startSafepayCheckout } from "../services/paymentService";
import { summarizeCart } from "../utils/cart";
import { EMPTY_ADDRESS, focusFirstError, validateAddress } from "../utils/address";
import { getApiErrorMessage } from "../utils/errors";
import CartSummary from "../components/cart/CartSummary";
import AddressFields from "../components/account/AddressFields";
import PageSkeleton from "../components/ui/PageSkeleton";
import ErrorMessage from "../components/ui/ErrorMessage";
import EmptyState from "../components/ui/EmptyState";
import Button from "../components/ui/Button";
import { CartIcon } from "../components/ui/Icons";
import type { CheckoutFormErrors, CheckoutFormState } from "../types";

const NEW_ADDRESS = "new";

// crypto.randomUUID is unavailable on plain-HTTP network addresses.
const newAttemptKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

export default function CheckoutPage() {
  useDocumentTitle("Checkout");
  const navigate = useNavigate();
  const { user } = useAuth();
  const { cart, status, error, reload, setCart } = useCart();
  // If saved addresses fail to load, checkout still works with a new address.
  const { profile, status: profileStatus } = useProfile();

  const [choice, setChoice] = useState<string | null>(null);
  const [form, setForm] = useState<CheckoutFormState>({ ...EMPTY_ADDRESS, fullName: user?.name ?? "" });
  const [saveNew, setSaveNew] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<CheckoutFormErrors>({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // One key per visit: retrying a request that already succeeded returns that order.
  const [attemptKey] = useState(newAttemptKey);
  const [method, setMethod] = useState<"cod" | "safepay">("cod");
  const [onlineAvailable, setOnlineAvailable] = useState(false);

  // If this fails, checkout still offers Cash on Delivery.
  useEffect(() => {
    const controller = new AbortController();
    fetchPaymentConfig(controller.signal).then(
      (config) => setOnlineAvailable(config.safepay),
      () => {},
    );
    return () => controller.abort();
  }, []);

  const summary = summarizeCart(cart);
  const addresses = profile?.addresses ?? [];
  const selected = choice ?? addresses.find((a) => a.isDefault)?._id ?? NEW_ADDRESS;
  const isNew = selected === NEW_ADDRESS;

  function handleChange(name: keyof CheckoutFormState, value: string) {
    setForm((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => ({ ...prev, [name]: undefined }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || !summary.canCheckout) return;

    if (isNew) {
      const errors = validateAddress(form);
      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors);
        focusFirstError(errors, "checkout");
        return;
      }
    }

    setSubmitting(true);
    setSubmitError("");
    try {
      const order = await createOrder({
        ...(isNew ? { shipping: form, saveAddress: saveNew } : { addressId: selected }),
        paymentMethod: method,
        idempotencyKey: attemptKey,
        expectedTotal: summary.total,
      });
      // The order page is in history before leaving, so Back returns to it.
      navigate(order?._id ? `/orders/${order._id}` : "/orders", {
        replace: true,
        state: { orderPlaced: true },
      });
      if (order?._id && method === "safepay") {
        startSafepayCheckout(order._id).catch((err: unknown) => {
          navigate(`/orders/${order._id}`, {
            replace: true,
            state: { paymentError: getApiErrorMessage(err, "Couldn't start the payment. Use Pay now to try again.") },
          });
        });
      }
    } catch (err) {
      setSubmitError(getApiErrorMessage(err, "We couldn't place your order. Check My orders before trying again."));
      setSubmitting(false);
      fetchCart()
        .then(setCart)
        .catch(() => {});
    }
  }

  let content;
  if (status === "loading" || profileStatus === "loading") {
    content = <PageSkeleton label="Preparing checkout…" />;
  } else if (status === "error") {
    content = <ErrorMessage title="Checkout unavailable" message={error} onRetry={reload} />;
  } else if (summary.isEmpty) {
    content = (
      <>
        {submitError && (
          <p className="feedback feedback--error" role="alert">
            {submitError}{" "}
            <Link to="/orders" className="text-link">
              View my orders
            </Link>
          </p>
        )}
        <EmptyState
          icon={<CartIcon size={22} />}
          title="Your cart is empty"
          message="Add something to your cart before checking out."
          actionLabel="Browse products"
          actionTo="/products"
        />
      </>
    );
  } else {
    content = (
      <div className="shop-layout">
        <div className="shop-layout__main">
          {summary.issueCount > 0 && (
            <p className="feedback feedback--warning" role="alert">
              Some items in your cart are unavailable or exceed the stock we have.{" "}
              <Link to="/cart" className="text-link">
                Review your cart
              </Link>
            </p>
          )}
          {submitError && (
            <p className="feedback feedback--error" role="alert">
              {submitError}{" "}
              <Link to="/cart" className="text-link">
                Review your cart
              </Link>
            </p>
          )}

          <form id="checkout-form" className="checkout-form card" onSubmit={handleSubmit} noValidate>
            <fieldset className="checkout-form__fieldset" disabled={submitting}>
              <legend className="checkout-form__legend">Shipping address</legend>

              {addresses.length > 0 && (
                <div className="choice-list">
                  {addresses.map((address) => (
                    <label key={address._id} className="choice">
                      <input
                        type="radio"
                        name="addressChoice"
                        checked={selected === address._id}
                        onChange={() => setChoice(address._id)}
                      />
                      <span>
                        <strong>{address.label || address.fullName}</strong>
                        <span className="choice__detail">
                          {address.fullName}, {address.address}, {address.city} {address.postalCode} · {address.phone}
                        </span>
                      </span>
                    </label>
                  ))}
                  <label className="choice">
                    <input type="radio" name="addressChoice" checked={isNew} onChange={() => setChoice(NEW_ADDRESS)} />
                    <strong>Use a new address</strong>
                  </label>
                </div>
              )}

              {isNew && (
                <>
                  <AddressFields idPrefix="checkout" form={form} errors={fieldErrors} onChange={handleChange} />
                  <label className="check-row">
                    <input type="checkbox" className="checkbox" checked={saveNew} onChange={(e) => setSaveNew(e.target.checked)} />
                    Save this address to my account
                  </label>
                </>
              )}
            </fieldset>

            <fieldset className="checkout-form__fieldset checkout-form__payment">
              <legend className="checkout-form__legend">Payment method</legend>
              <div className="choice-list">
                <label className="choice">
                  <input type="radio" name="payment" checked={method === "cod"} onChange={() => setMethod("cod")} />
                  <span>
                    <strong>Cash on Delivery</strong>
                    <span className="choice__detail">Pay in cash when your order arrives.</span>
                  </span>
                </label>
                {onlineAvailable && (
                  <label className="choice">
                    <input type="radio" name="payment" checked={method === "safepay"} onChange={() => setMethod("safepay")} />
                    <span>
                      <strong>Pay online with Safepay</strong>
                      <span className="choice__detail">You will be taken to Safepay&rsquo;s secure page to pay.</span>
                    </span>
                  </label>
                )}
              </div>
            </fieldset>
          </form>
        </div>

        <CartSummary summary={summary} showItems>
          <Button
            type="submit"
            form="checkout-form"
            size="lg"
            block
            disabled={submitting || !summary.canCheckout}
            aria-busy={submitting}
          >
            {submitting ? "Placing order…" : method === "safepay" ? "Continue to payment" : "Place order"}
          </Button>
          <p className="summary__note">
            {method === "safepay" ? "Your order is held while you pay on Safepay." : "No online payment is taken at this step."}
          </p>
          <Link to="/cart" className="text-link summary__link">
            Back to cart
          </Link>
        </CartSummary>
      </div>
    );
  }

  return (
    <section className="page">
      <div className="container">
        <header className="page__header">
          <h1 className="page__title">Checkout</h1>
          <p className="page__description">Confirm your address and review your order.</p>
        </header>
        {content}
      </div>
    </section>
  );
}
