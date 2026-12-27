import { Link } from "react-router-dom";
import useMyOrders from "../hooks/useMyOrders";
import useDocumentTitle from "../hooks/useDocumentTitle";
import OrderTable from "../components/orders/OrderTable";
import PageSkeleton from "../components/ui/PageSkeleton";
import ErrorMessage from "../components/ui/ErrorMessage";

export default function OrdersPage() {
  useDocumentTitle("My orders");
  const { orders, status, error, reload } = useMyOrders();

  return (
    <section className="page sc"><div className="container">
      <h1 className="page__title">My orders</h1>
      {status === "loading" && <PageSkeleton label="Loading your orders…" />}
      {status === "error" && <ErrorMessage title="Orders unavailable" message={error} onRetry={reload} />}
      {status === "success" && orders.length === 0 && <p>You have no orders yet. <Link to="/products">Browse products</Link></p>}
      {status === "success" && orders.length > 0 && <OrderTable orders={orders} />}
    </div></section>
  );
}
