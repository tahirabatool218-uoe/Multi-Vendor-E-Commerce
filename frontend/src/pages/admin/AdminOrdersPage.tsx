import { useState, type ChangeEvent } from "react";
import type { Order, OrderStatus } from "../../types";
import { ORDER_STATUS_OPTIONS } from "../../types";
import useDocumentTitle from "../../hooks/useDocumentTitle";
import usePaged from "../../hooks/usePaged";
import { Link } from "react-router-dom";
import { updateOrderStatus } from "../../services/orderService";
import { getApiErrorMessage } from "../../utils/errors";
import { formatPrice, pluralize } from "../../utils/formatters";
import { formatOrderDate, shortOrderId } from "../../utils/orders";
import LoadingSpinner from "../../components/ui/LoadingSpinner";
import ErrorMessage from "../../components/ui/ErrorMessage";
import EmptyState from "../../components/ui/EmptyState";
import { paymentStatusLabel } from "../../utils/payments";
import OrderStatusBadge from "../../components/orders/OrderStatusBadge";
import { ReceiptIcon } from "../../components/ui/Icons";

const STATUS_OPTIONS = ORDER_STATUS_OPTIONS;

interface OrderRowProps {
  order: Order;
  onStatusChange: (orderId: string, nextStatus: OrderStatus) => void;
}

function OrderRow({ order, onStatusChange }: OrderRowProps) {
  const [updating, setUpdating] = useState(false);
  const [rowError, setRowError] = useState("");
  const items = Array.isArray(order.items) ? order.items : [];

  async function handleChange(event: ChangeEvent<HTMLSelectElement>) {
    const nextStatus = event.target.value as OrderStatus;
    if (nextStatus === order.status) return;

    setRowError("");
    setUpdating(true);
    try {
      const updated = await updateOrderStatus(order._id, nextStatus);
      onStatusChange(order._id, updated?.status ?? nextStatus);
    } catch (err) {
      setRowError(getApiErrorMessage(err, "Couldn't update the order status. Please try again."));
    } finally {
      setUpdating(false);
    }
  }

  return (
    <tr>
      <td data-label="Order">
        <Link className="admin-table__name" to={`/admin/orders/${order._id}`}>{shortOrderId(order._id)}</Link>
        <p className="admin-table__meta">{formatOrderDate(order.createdAt, { withTime: true })}</p>
      </td>
      <td data-label="Customer">
        {order.user?.name || "—"}
        <p className="admin-table__meta">{order.user?.email || ""}</p>
      </td>
      <td data-label="Items">{pluralize(items.length, "item")}</td>
      <td data-label="Total">
        {formatPrice(order.totalAmount)}
        {paymentStatusLabel(order) && <p className="admin-table__meta">{paymentStatusLabel(order)}</p>}
      </td>
      <td data-label="Status">
        <div className="admin-order-status">
          <select
            className="input admin-order-status__select"
            value={order.status}
            onChange={handleChange}
            disabled={updating || order.status === "Cancelled"}
            aria-label={`Update status for order ${shortOrderId(order._id)}`}
          >
            {STATUS_OPTIONS.filter((o) => o === order.status || ({
              Pending: ["Processing", "Shipped", "Delivered", "Cancelled"], Processing: ["Shipped", "Delivered", "Cancelled"],
              Shipped: ["Delivered", "Cancelled"], Delivered: [], Cancelled: [],
            } as Record<string, string[]>)[order.status]?.includes(o)).map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <OrderStatusBadge status={order.status} />
        </div>
        {rowError && (
          <p className="field__error" role="alert">
            {rowError}
          </p>
        )}
      </td>
    </tr>
  );
}

export default function AdminOrdersPage() {
  useDocumentTitle("Manage orders");
  const { items: orders, total, status, reload, field, select, pager } = usePaged<Order>("/admin/orders");
  const error = "Unable to load orders.";
  const handleStatusChange = () => reload();

  let content;
  if (status === "loading") {
    content = <LoadingSpinner label="Loading orders…" />;
  } else if (status === "error") {
    content = <ErrorMessage title="Orders unavailable" message={error} onRetry={reload} />;
  } else if (orders.length === 0) {
    content = (
      <EmptyState
        icon={<ReceiptIcon size={22} />}
        title="No orders found"
        message="Orders placed by customers will show up here."
      />
    );
  } else {
    content = (
      <div className="card admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">Order</th>
              <th scope="col">Customer</th>
              <th scope="col">Items</th>
              <th scope="col">Total</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <OrderRow key={order._id} order={order} onStatusChange={handleStatusChange} />
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <section className="page">
      <div className="container">
        <header className="page__header">
          <h1 className="page__title">Orders</h1>
          <p className="page__description">
            {status === "success" ? pluralize(total, "order") : "Review and update customer orders."}
          </p>
        </header>
        <div className="admin-filters">
          <label>Search{field("q", "Customer, email or full order ID")}</label>
          <label>Status{select("status", "All statuses", [...STATUS_OPTIONS])}</label>
          {field("from", "From date", "date")}
          {field("to", "To date", "date")}
        </div>
        {content}
        {pager}
      </div>
    </section>
  );
}
