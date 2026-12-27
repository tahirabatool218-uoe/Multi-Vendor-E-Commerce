import { useEffect, useState } from "react";
import api from "../services/api";
import { Link, useParams } from "react-router-dom";
import { SalesTrend, SellerNav, StatusBadge } from "../components/seller/SellerUI";
import Skeleton from "../components/ui/Skeleton";
import { useToast } from "../context/ToastContext";
import usePaged from "../hooks/usePaged";
import Button from "../components/ui/Button";
import StatCard from "../components/ui/StatCard";
import { getApiErrorMessage } from "../utils/errors";
import { formatPrice } from "../utils/formatters";
import { paymentMethodLabel, paymentStatusLabel } from "../utils/payments";
import type { OrderStatus } from "../types";

type SellerOrder = { paymentMethod: "cod" | "safepay"; paymentStatus?: "pending" | "paid" | "failed"; _id: string; createdAt: string; status: string; total: number; shippingAddress: string; items: { name: string; quantity: number }[] };
const NEXT: Record<string, string> = { Pending: "Processing", Processing: "Shipped", Shipped: "Delivered" };
// Unpaid online orders must not be shipped.
const nextFor = (o: SellerOrder) => (o.paymentMethod === "safepay" && o.paymentStatus !== "paid" ? "" : NEXT[o.status]);
const payment = (o: SellerOrder) => paymentStatusLabel({ ...o, status: o.status as OrderStatus });

export function SellerOrders() {
  const list = usePaged<SellerOrder>("/seller/orders");
  const { toast } = useToast();
  const move = (o: SellerOrder) => {
    api.patch(`/seller/orders/${o._id}`, { status: NEXT[o.status] }).then(
      () => { toast({ tone: "success", title: `Marked ${NEXT[o.status]}` }); list.reload(); },
      (e) => toast({ tone: "error", title: getApiErrorMessage(e, "Could not update") }),
    );
  };
  return (
    <>
      <div className="sc-filters" role="search" aria-label="Filter orders">
        <label>Order ID{list.field("q", "Search by order ID")}</label>
        <label>Status{list.select("status", "All statuses", ["Pending", "Processing", "Shipped", "Delivered", "Cancelled"])}</label>
        {list.field("from", "From", "date")}
        {list.field("to", "To", "date")}
      </div>
      {list.status === "loading" && <Skeleton />}
      {list.status === "error" && <p className="field__error">Could not load orders.</p>}
      {list.status === "success" && !list.items.length && <p className="sc-panel sc-empty">No orders found.</p>}
      {list.items.length > 0 && (
        <div className="admin-table-wrap"><table className="admin-table">
          <thead><tr>{["Order", "Date", "Ship to", "Products", "Total", "Payment", "Status", "Action"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{list.items.map((o) => (
            <tr key={o._id}>
              <td data-label="Order"><Link to={`/seller/orders/${o._id}`}>#{o._id.slice(-6)}</Link></td>
              <td data-label="Date">{new Date(o.createdAt).toLocaleDateString()}</td>
              <td data-label="Ship to">{o.shippingAddress}</td>
              <td data-label="Products">{o.items.map((i) => `${i.name} × ${i.quantity}`).join(", ")}</td>
              <td data-label="Total">{formatPrice(o.total)}</td>
              <td data-label="Payment">{paymentMethodLabel(o.paymentMethod)}<p className="sc-muted">{payment(o)}</p></td>
              <td data-label="Status"><StatusBadge status={o.status} /></td>
              <td data-label="Action">{nextFor(o) ? <Button size="sm" onClick={() => move(o)}>Mark {nextFor(o)}</Button> : <Link to={`/seller/orders/${o._id}`}>View details</Link>}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      {list.pager}
    </>
  );
}

type Analytics = {
  summary: { revenue: number; units: number; orders: number };
  trend: { _id: string; revenue: number }[];
  products: { _id: string; name: string; units: number; revenue: number }[];
  statuses: { _id: string; count: number }[];
};

export function SellerAnalytics() {
  const [filter, setFilter] = useState({ unit: "day", from: "", to: "" });
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    setData(null);
    setError("");
    api.get<Analytics>("/seller/analytics", { params: filter }).then(
      (r) => { if (live) setData(r.data); },
      () => { if (live) setError("Could not load analytics."); },
    );
    return () => { live = false; };
  }, [filter]);
  return (
    <>
      <div className="sc-filters" role="search" aria-label="Filter analytics">
        <label>Group by<select className="input" value={filter.unit} onChange={(e) => setFilter({ ...filter, unit: e.target.value })}>
          <option value="day">Daily</option><option value="week">Weekly</option><option value="month">Monthly</option>
        </select></label>
        {(["from", "to"] as const).map((k) => (
          <label key={k}>{k === "from" ? "From" : "To"}<input className="input" type="date" value={filter[k]} onChange={(e) => setFilter({ ...filter, [k]: e.target.value })} /></label>
        ))}
      </div>
      {error && <p className="field__error" role="alert">{error}</p>}
      {!data && !error && <Skeleton />}
      {data && (
        <>
          <div className="sc-stats">
            <StatCard label="Delivered revenue" value={formatPrice(data.summary.revenue)} />
            <StatCard label="Delivered orders" value={String(data.summary.orders)} />
            <StatCard label="Units sold" value={String(data.summary.units)} />
          </div>
          <div className="sc-panel"><h2>Sales trend</h2><SalesTrend trend={data.trend} /></div>
          <div className="sc-cols">
            <div className="sc-panel"><h2>Product performance</h2>
              {!data.products.length && <p className="sc-empty">Nothing sold yet.</p>}
              <ul className="sc-list">{data.products.map((p) => <li key={p._id}><span>{p.name}</span><span>{p.units} sold</span><strong>{formatPrice(p.revenue)}</strong></li>)}</ul>
            </div>
            <div className="sc-panel"><h2>Orders by status</h2>
              {!data.statuses.length && <p className="sc-empty">No orders in this period.</p>}
              <ul className="sc-list">{data.statuses.map((s) => <li key={s._id}><StatusBadge status={s._id} /><strong>{s.count}</strong></li>)}</ul>
            </div>
          </div>
        </>
      )}
    </>
  );
}

export function SellerOrderPage() {
  const { id } = useParams();
  const { toast } = useToast();
  const [order, setOrder] = useState<(SellerOrder & { customer: string }) | null>(null);
  const [error, setError] = useState("");
  const load = () => api.get(`/seller/orders/${id}`).then((r) => setOrder(r.data.order), (e) => setError(getApiErrorMessage(e, "Order not found")));
  useEffect(() => { void load(); }, [id]);
  const move = (status: string) => api.patch(`/seller/orders/${id}`, { status }).then(load, (e) => toast({ tone: "error", title: getApiErrorMessage(e, "Could not update") }));
  return (
    <section className="page sc"><div className="container">
      <SellerNav active="Orders" />
      <Link to="/seller?tab=Orders">Back to orders</Link>
      {error && <p className="field__error" role="alert">{error}</p>}
      {!order && !error && <Skeleton />}
      {order && (
        <>
          <header className="sc-head">
            <div><h1 className="page__title">Order #{order._id.slice(-6)}</h1><p className="sc-muted">{new Date(order.createdAt).toLocaleString()}</p></div>
            {nextFor(order) && <Button size="sm" onClick={() => void move(nextFor(order))}>Mark {nextFor(order)}</Button>}
          </header>
          <div className="sc-cols">
            <div className="sc-panel"><h2>Customer</h2><p><strong>{order.customer}</strong></p><p>{order.shippingAddress}</p></div>
            <div className="sc-panel"><h2>Status and payment</h2><p><StatusBadge status={order.status} /></p><p>{paymentMethodLabel(order.paymentMethod)}{payment(order) && `, ${payment(order)}`}</p></div>
          </div>
          <div className="sc-panel"><h2>Products</h2>
            <ul className="sc-list">{order.items.map((i, n) => <li key={n}><span>{i.name}</span><span>× {i.quantity}</span></li>)}</ul>
            <p><strong>Your total: {formatPrice(order.total)}</strong></p>
          </div>
        </>
      )}
    </div></section>
  );
}
