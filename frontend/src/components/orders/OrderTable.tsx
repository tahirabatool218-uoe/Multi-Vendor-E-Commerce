import { Link } from "react-router-dom";
import type { Order } from "../../types";
import { formatPrice, pluralize } from "../../utils/formatters";
import { formatOrderDate, shortOrderId } from "../../utils/orders";
import { paymentStatusLabel } from "../../utils/payments";
import OrderStatusBadge from "./OrderStatusBadge";

export default function OrderTable({ orders }: { orders: Order[] }) {
  return (
    <div className="admin-table-wrap"><table className="admin-table">
      <thead><tr><th>Order</th><th>Items</th><th>Date</th><th>Status</th><th className="num">Total</th></tr></thead>
      <tbody>{orders.map((o) => (
        <tr key={o._id}>
          <td data-label="Order"><Link className="admin-table__name" to={`/orders/${o._id}`}>{shortOrderId(o._id)}</Link></td>
          <td data-label="Items" className="admin-table__comment">
            {o.items?.[0]?.name}
            {(o.items?.length ?? 0) > 1 && <p className="admin-table__meta">and {pluralize(o.items!.length - 1, "more item")}</p>}
          </td>
          <td data-label="Date">{formatOrderDate(o.createdAt)}</td>
          <td data-label="Status"><OrderStatusBadge status={o.status} /><p className="admin-table__meta">{paymentStatusLabel(o)}</p></td>
          <td data-label="Total" className="num">{formatPrice(o.totalAmount)}</td>
        </tr>
      ))}</tbody>
    </table></div>
  );
}
