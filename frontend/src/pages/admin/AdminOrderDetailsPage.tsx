import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../../services/api";
import type { Order, OrderStatus } from "../../types";
import Button from "../../components/ui/Button";
import { updateOrderStatus } from "../../services/orderService";
import { getApiErrorMessage } from "../../utils/errors";
import { formatPrice } from "../../utils/formatters";
import { paymentMethodLabel, paymentStatusLabel } from "../../utils/payments";

const NEXT: Record<string, OrderStatus[]> = {
  Pending: ["Processing", "Shipped", "Delivered", "Cancelled"],
  Processing: ["Shipped", "Delivered", "Cancelled"],
  Shipped: ["Delivered", "Cancelled"],
};

// Status changes cannot be undone, so the choice is confirmed with a button.
function StatusControl({ order, onChange }: { order: Order; onChange: (s: OrderStatus) => void }) {
  const [next, setNext] = useState<OrderStatus | "">("");
  const [error, setError] = useState("");
  const options = NEXT[order.status];
  if (!options) return null;
  const apply = () => {
    if (!next) return;
    setError("");
    updateOrderStatus(order._id, next).then(
      () => { onChange(next); setNext(""); },
      (e) => setError(getApiErrorMessage(e, "Could not update the status.")),
    );
  };
  return (
    <div className="admin-header__actions">
      <select className="input" aria-label="New status" value={next} onChange={(e) => setNext(e.target.value as OrderStatus)}>
        <option value="">Change status…</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
      <Button size="sm" disabled={!next} onClick={apply}>Confirm</Button>
      {error && <p className="field__error" role="alert">{error}</p>}
    </div>
  );
}

export default function AdminOrderDetailsPage() {
  const { id } = useParams();
  const [order, setOrder] = useState<(Order & { user?: { phone?: string } }) | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api.get(`/admin/orders/${id}`).then((r) => setOrder(r.data.order), () => setFailed(true));
  }, [id]);

  if (failed) return <p role="alert">Order could not be loaded.</p>;
  if (!order) return <p>Loading…</p>;
  const items = order.items ?? [];
  const sellers = [...new Set(items.map((i) => i.sellerName ?? "Unknown seller"))];
  return (
    <section className="page"><div className="container">
      <Link to="/admin/orders">Back to orders</Link>
      <h1 className="page__title">Order {order._id.slice(-6)}</h1>
      <div className="card admin-detail">
        <p>Status: {order.status}</p>
        <StatusControl order={order} onChange={(status) => setOrder({ ...order, status })} />
        <p>Customer: {order.user?.name} · {order.user?.email} {order.user?.phone}</p>
        <p>Shipping address: {order.shippingAddress}</p>
        <p>Payment: {paymentMethodLabel(order.paymentMethod)}{paymentStatusLabel(order) && ` · ${paymentStatusLabel(order)}`}</p>
        {order.paymentTracker && <p>Safepay tracker: {order.paymentTracker}</p>}
      </div>
      {sellers.map((seller) => (
        <div key={seller} className="card admin-detail">
          <h2>{seller}</h2>
          {items.filter((i) => (i.sellerName ?? "Unknown seller") === seller).map((i, n) => (
            <p key={n}>{i.name} × {i.quantity} · {formatPrice(Number(i.price ?? 0) * i.quantity)}</p>
          ))}
        </div>
      ))}
      <div className="card admin-detail">
        <p>Subtotal: {formatPrice(order.subtotal ?? order.totalAmount)}</p>
        <p>Shipping: {formatPrice(order.shippingFee ?? 0)}</p>
        <p><strong>Total: {formatPrice(order.totalAmount)}</strong></p>
      </div>
    </div></section>
  );
}
