import { useEffect, useState } from "react";
import { startSafepayCheckout } from "../../services/paymentService";
import { getApiErrorMessage } from "../../utils/errors";
import Button from "../ui/Button";

export default function PayNowButton({ orderId, label = "Pay now" }: { orderId: string; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Coming back with the browser's Back button can restore the busy state.
  useEffect(() => {
    const reset = () => setBusy(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  async function handlePay() {
    setBusy(true);
    setError("");
    try {
      await startSafepayCheckout(orderId);
    } catch (err) {
      setError(getApiErrorMessage(err, "Couldn't start the payment. Please try again."));
      setBusy(false);
    }
  }

  return (
    <>
      {error && (
        <p className="feedback feedback--error" role="alert">
          {error}
        </p>
      )}
      <Button block onClick={handlePay} disabled={busy} aria-busy={busy}>
        {busy ? "Opening Safepay…" : label}
      </Button>
    </>
  );
}
