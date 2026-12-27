import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import useCart from "../hooks/useCart";
import useMyOrders from "../hooks/useMyOrders";
import useDocumentTitle from "../hooks/useDocumentTitle";
import StatCard from "../components/ui/StatCard";
import OrderTable from "../components/orders/OrderTable";
import PageSkeleton from "../components/ui/PageSkeleton";
import ErrorMessage from "../components/ui/ErrorMessage";

export default function DashboardPage() {
  useDocumentTitle("Dashboard");
  const { user } = useAuth();
  const { cart } = useCart();
  const { orders, status, error, reload } = useMyOrders();
  const inCart = cart?.items?.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
  const delivered = orders.filter((o) => o.status === "Delivered").length;
  const active = orders.filter((o) => o.status !== "Delivered" && o.status !== "Cancelled").length;

  return (
    <section className="page sc"><div className="container">
      <header className="sc-head">
        <div><h1 className="page__title">Hello, {user?.name ?? "there"}</h1><p className="sc-muted">Your orders, refunds and account in one place.</p></div>
        <Link className="btn btn--primary btn--sm" to="/products">Browse products</Link>
      </header>
      {status === "loading" && <PageSkeleton label="Loading your orders…" />}
      {status === "error" && <ErrorMessage title="Orders unavailable" message={error} onRetry={reload} />}
      {status === "success" && (
        <>
          <div className="sc-stats">
            {([["All orders", orders.length, "/orders"], ["On the way", active, "/orders"], ["Delivered", delivered, "/orders"], ["Items in cart", inCart, "/cart"]] as const).map(([label, value, to]) => (
              <Link key={label} className="sc-tile" to={to}><StatCard label={label} value={String(value)} /></Link>
            ))}
          </div>
          <div className="sc-panel"><h2>Recent orders</h2>
            {orders.length ? <OrderTable orders={orders.slice(0, 5)} /> : <p className="sc-empty">No orders yet.</p>}
          </div>
          <div className="sc-panel"><h2>Quick links</h2>
            <div className="admin-header__actions">
              <Link className="btn btn--secondary btn--sm" to="/refunds">Request a refund</Link>
              <Link className="btn btn--secondary btn--sm" to="/account">Edit account and addresses</Link>
            </div>
          </div>
        </>
      )}
    </div></section>
  );
}
