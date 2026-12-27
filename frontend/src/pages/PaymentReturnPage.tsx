import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { verifyPayment, type VerifiedPayment } from "../services/paymentService";
import { getApiErrorMessage } from "../utils/errors";
import { formatPrice } from "../utils/formatters";
import { shortOrderId } from "../utils/orders";
import useDocumentTitle from "../hooks/useDocumentTitle";
import PayNowButton from "../components/orders/PayNowButton";
import Button from "../components/ui/Button";

const ATTEMPTS = 5;
const DELAY_MS = 3000;

/**
 * Where Safepay sends the customer back. Arriving here proves nothing: the
 * result shown is what the server learned from Safepay.
 */
export default function PaymentReturnPage({ cancelled = false }: { cancelled?: boolean }) {
  useDocumentTitle(cancelled ? "Payment cancelled" : "Payment result");
  const { orderId = "" } = useParams();
  const [result, setResult] = useState<VerifiedPayment["order"] | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");
  const [round, setRound] = useState(0);

  useEffect(() => {
    let live = true;
    let timer: number | undefined;
    // A completed payment can take a few seconds to show; a cancelled one won't.
    const attempts = cancelled ? 1 : ATTEMPTS;

    const check = (attempt: number) => {
      verifyPayment(orderId).then(
        ({ order }) => {
          if (!live) return;
          setResult(order);
          setError("");
          if (order.paymentStatus === "pending" && order.status !== "Cancelled" && attempt < attempts) {
            timer = window.setTimeout(() => check(attempt + 1), DELAY_MS);
          } else {
            setChecking(false);
          }
        },
        (err) => {
          if (!live) return;
          setError(getApiErrorMessage(err, "We couldn't check this payment. Please try again."));
          setChecking(false);
        },
      );
    };

    setChecking(true);
    check(1);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [orderId, cancelled, round]);

  const paid = result?.paymentStatus === "paid";
  const orderCancelled = result?.status === "Cancelled";

  let tone = "warning";
  let title = "Payment not confirmed yet";
  let message = "If money left your account, do not pay again. Check again in a moment.";
  if (paid && (orderCancelled || result?.refundRequired)) {
    title = "Payment received, refund required";
    message = "This payment cannot be applied to the order. Please contact the store for a refund.";
  } else if (paid) {
    tone = "success";
    title = "Payment successful";
    message = "Thank you! Your order is paid and the sellers can now prepare it.";
  } else if (orderCancelled) {
    title = "Order cancelled";
    message = "This order was cancelled and has not been paid.";
  } else if (result?.paymentStatus === "failed") {
    tone = "error";
    title = "Payment failed";
    message = "Your payment did not go through. Your order is saved, so you can try again.";
  } else if (cancelled) {
    title = "Payment cancelled";
    message = "You left checkout before paying. Your order is saved: pay now, or cancel it from the order page.";
  }

  return (
    <section className="page">
      <div className="container">
        <header className="page__header">
          <h1 className="page__title">{checking ? "Checking your payment…" : error ? "Payment status unknown" : title}</h1>
          <p className="page__description">Order {shortOrderId(orderId)}</p>
        </header>
        <div className="card admin-detail">
          {error ? (
            <p className="feedback feedback--error" role="alert">
              {error}
            </p>
          ) : (
            !checking && (
              <p className={`feedback feedback--${tone}`} role="status">
                {message}
              </p>
            )
          )}
          {result && <p>Order total: {formatPrice(result.totalAmount)}</p>}
          {!checking && !paid && !orderCancelled && (
            <>
              <Button variant="secondary" block onClick={() => setRound((n) => n + 1)}>
                Check again
              </Button>
              {result && <PayNowButton orderId={orderId} label="Pay with Safepay" />}
            </>
          )}
          <Link to={`/orders/${orderId}`} className="text-link">
            View order
          </Link>
        </div>
      </div>
    </section>
  );
}
