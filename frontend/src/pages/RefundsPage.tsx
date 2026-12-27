import { useCallback, useEffect, useState, type FormEvent } from "react";
import api from "../services/api";
import Button from "../components/ui/Button";
import usePaged from "../hooks/usePaged";
import useDocumentTitle from "../hooks/useDocumentTitle";
import { getApiErrorMessage } from "../utils/errors";
import Dialog from "../components/ui/Dialog";
import { useToast } from "../context/ToastContext";
import { Products, RefundDetails, StatusBadge, money, payMethod, type Refund } from "./refundShared";

interface Eligible { _id: string; totalAmount: number; items: { product: string; name: string; price: number; quantity: number }[] }

export default function RefundsPage() {
  useDocumentTitle("My refunds");
  const { items, status, pager, reload } = usePaged<Refund>("/refunds");
  const [orders, setOrders] = useState<Eligible[]>([]);
  const [reasons, setReasons] = useState<string[]>([]);
  const [orderId, setOrderId] = useState("");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<Refund | null>(null);
  const { toast } = useToast();
  const order = orders.find((o) => o._id === orderId);

  const load = useCallback(() => {
    api.get("/refunds/eligible").then(
      (r) => { setOrders(r.data.orders); setReasons(r.data.reasons); },
      (e) => setMessage(getApiErrorMessage(e, "Could not load your orders")),
    );
  }, []);
  useEffect(load, [load]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const picked = Object.entries(qty).filter(([, n]) => n > 0).map(([product, quantity]) => ({ product, quantity }));
    if (!picked.length) return setMessage("Choose a quantity for at least one product");
    setBusy(true);
    api.post("/refunds", { orderId, items: picked, reason, details }).then(
      (r) => { toast({ tone: "success", title: `Request ${r.data.refundId} submitted` }); setMessage(""); setReason(""); setOrderId(""); setQty({}); setDetails(""); load(); reload(); },
      (e) => { const text = getApiErrorMessage(e, "Could not submit the request"); setMessage(text); toast({ tone: "error", title: text }); },
    ).finally(() => setBusy(false));
  };

  return (
    <section className="page sc"><div className="container">
      <h1 className="page__title">My refunds</h1>
      <p>Request a refund for an eligible order and track its progress.</p>
      <div className="rf-layout">
      <form className="rf-form" onSubmit={submit}>
        <h2>New request</h2>
        <label>Order
          <select className="input" required value={orderId} onChange={(e) => { setOrderId(e.target.value); setQty({}); setMessage(""); }}>
            <option value="">{orders.length ? "Choose an order" : "No eligible orders"}</option>
            {orders.map((o) => <option key={o._id} value={o._id}>#{o._id.slice(-8)}: {o.items.map((i) => i.name).join(", ")} ({money(o.totalAmount)})</option>)}
          </select>
        </label>
        {order?.items.map((i) => (
          <label key={i.product}>Quantity of {i.name} ({money(i.price)}, up to {i.quantity})
            <input className="input" type="number" min={0} max={i.quantity} value={qty[i.product] ?? 0} onChange={(e) => setQty({ ...qty, [i.product]: Number(e.target.value) })} />
          </label>
        ))}
        <label>Refund reason
          <select className="input" required value={reason} onChange={(e) => setReason(e.target.value)}>
            <option value="">Choose a reason</option>
            {reasons.map((x) => <option key={x}>{x}</option>)}
          </select>
        </label>
        <label>Additional details (optional, {details.length}/1000)
          <textarea className="input" rows={4} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} />
        </label>
        {message && <p className="rf-error" role="alert">{message}</p>}
        <Button type="submit" disabled={busy || !order}>{busy ? "Submitting…" : "Request refund"}</Button>
      </form>
      <div className="rf-main">
      <h2>Your requests</h2>
      {status === "loading" && <p>Loading refunds…</p>}
      {status === "error" && <p role="alert">Could not load refunds.</p>}
      {status === "success" && !items.length && <p className="rf-empty">No refund requests yet. Delivered or cancelled paid orders can be refunded from the form.</p>}
      <div className="rf-list">{items.map((r) => (
        <article className="rf-card" key={r._id}>
          <header className="rf-row">
            <div><strong>{r.refundId}</strong><small>Order #{r.order?._id.slice(-8)}, requested {new Date(r.createdAt).toLocaleDateString("en-PK", { dateStyle: "medium" })}</small></div>
            <StatusBadge status={r.status} />
          </header>
          <Products r={r} />
          <footer className="rf-row">
            <div><strong>{money(r.amount)}</strong><small>{payMethod(r)}, {r.reason.toLowerCase()}</small></div>
            <Button size="sm" variant="secondary" onClick={() => setView(r)}>View details</Button>
          </footer>
        </article>
      ))}</div>
      {items.length > 0 && pager}
      </div>
      </div>
      <Dialog open={Boolean(view)} onClose={() => setView(null)} title={view?.refundId ?? ""}
        footer={<Button size="sm" onClick={() => setView(null)}>Close</Button>}>
        {view && <RefundDetails r={view} />}
      </Dialog>
    </div></section>
  );
}
