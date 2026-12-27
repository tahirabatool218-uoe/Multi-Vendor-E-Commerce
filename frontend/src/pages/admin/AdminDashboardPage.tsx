import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../services/api";
import useDocumentTitle from "../../hooks/useDocumentTitle";
import ErrorMessage from "../../components/ui/ErrorMessage";
import LoadingSpinner from "../../components/ui/LoadingSpinner";
import OrderStatusBadge from "../../components/orders/OrderStatusBadge";
import { ORDER_STATUS_OPTIONS, type OrderStatus } from "../../types";
import { formatPrice } from "../../utils/formatters";

type Stats = {
  products: number; customers: number; sellers: number; orders: number; revenue: number;
  byStatus?: Record<string, number> | { _id: string; count: number }[];
  monthly: Record<string, number>;
  recentOrders: { _id: string; status: OrderStatus; totalAmount: number }[];
  recentProducts: { _id: string; name: string; stock: number }[];
};

export default function AdminDashboardPage() {
  useDocumentTitle("Admin dashboard");
  const [data, setData] = useState<Stats | null>(null);
  const [failed, setFailed] = useState(false);
  const load = () => { setFailed(false); api.get<Stats>("/admin/stats").then((r) => setData(r.data), () => setFailed(true)); };
  useEffect(load, []);

  const count = (status: string) =>
    Array.isArray(data?.byStatus) ? data.byStatus.find((s) => s._id === status)?.count ?? 0 : data?.byStatus?.[status] ?? 0;

  return (
    <section className="page"><div className="container">
      <h1 className="page__title">Dashboard</h1>
      {failed && <ErrorMessage title="Dashboard unavailable" message="Could not load the figures." onRetry={load} />}
      {!data && !failed && <LoadingSpinner label="Loading dashboard…" />}
      {data && (
        <>
          <div className="kpis">
            <Link to="/admin/orders">Delivered revenue<strong>{formatPrice(data.revenue)}</strong></Link>
            <Link to="/admin/orders">Orders<strong>{data.orders}</strong></Link>
            <Link to="/admin/products">Products<strong>{data.products}</strong></Link>
            <Link to="/admin/customers">Customers<strong>{data.customers}</strong></Link>
          </div>
          <div className="chart">
            <h2 className="panel-title">Sales by month</h2>
            {Object.keys(data.monthly).length === 0 ? <p>The chart appears after the first delivered order.</p> : (
              <div className="chart__bars">
                {Object.entries(data.monthly).sort().slice(-12).map(([month, value]) => (
                  <div key={month}>
                    <span>{formatPrice(value)}</span>
                    <i style={{ height: `${(value / Math.max(...Object.values(data.monthly), 1)) * 140}px` }} />
                    <span>{month}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="dash-grid">
            <div>
              <h2>Recent orders</h2>
              <div className="admin-table-wrap"><table className="admin-table">
                <thead><tr><th>Order</th><th>Status</th><th className="num">Total</th></tr></thead>
                <tbody>{data.recentOrders.map((o) => (
                  <tr key={o._id}>
                    <td data-label="Order"><Link to={`/admin/orders/${o._id}`}>#{o._id.slice(-6).toUpperCase()}</Link></td>
                    <td data-label="Status"><OrderStatusBadge status={o.status} /></td>
                    <td data-label="Total" className="num">{formatPrice(o.totalAmount)}</td>
                  </tr>
                ))}</tbody>
              </table></div>
            </div>
            <div>
              <h2>Orders by status</h2>
              <div className="admin-table-wrap"><table className="admin-table"><tbody>
                {ORDER_STATUS_OPTIONS.map((s) => <tr key={s}><td>{s}</td><td className="num">{count(s)}</td></tr>)}
              </tbody></table></div>
            </div>
            <div>
              <h2>Latest product activity</h2>
              <div className="admin-table-wrap"><table className="admin-table">
                <thead><tr><th>Product</th><th className="num">Stock</th></tr></thead>
                <tbody>{data.recentProducts.map((p) => <tr key={p._id}><td data-label="Product">{p.name}</td><td data-label="Stock" className="num">{p.stock}</td></tr>)}</tbody>
              </table></div>
            </div>
          </div>
        </>
      )}
    </div></section>
  );
}
