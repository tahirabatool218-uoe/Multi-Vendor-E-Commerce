import Facts, { DetailCard } from "../../components/ui/Facts";
import { useState } from "react";
import api from "../../services/api";
import usePaged from "../../hooks/usePaged";
import Dialog from "../../components/ui/Dialog";
import Button from "../../components/ui/Button";
import OrderStatusBadge from "../../components/orders/OrderStatusBadge";
import type { OrderStatus } from "../../types";
import { formatPrice } from "../../utils/formatters";

type Row = { _id: string; name: string; email: string; phone?: string };
type Past = { _id: string; status: OrderStatus; totalAmount: number };

export default function AdminCustomersPage() {
  const { items, status, field, pager } = usePaged<Row>("/admin/customers");
  const [picked, setPicked] = useState<{ customer: Row; orders: Past[] } | null>(null);
  const [error, setError] = useState("");
  const open = (id: string) => {
    setError("");
    api.get(`/admin/customers/${id}`).then((r) => setPicked(r.data), () => setError("Could not load this customer."));
  };

  return (
    <section className="page"><div className="container">
      <h1 className="page__title">Customers</h1>
      <div className="admin-filters"><label>Search{field("q", "Search name or email")}</label></div>
      {(error || status === "error") && <p className="field__error" role="alert">{error || "Unable to load customers."}</p>}
      {status === "loading" && <p>Loading…</p>}
      {status === "success" && items.length === 0 && <p className="admin-empty">No customers found.</p>}
      {items.length > 0 && (
        <div className="card admin-table-wrap"><table className="admin-table">
          <thead><tr><th>Name</th><th>Email</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{items.map((c) => (
            <tr key={c._id}>
              <td data-label="Name"><span className="avatar" aria-hidden="true">{c.name.charAt(0).toUpperCase()}</span>{c.name}</td>
              <td data-label="Email">{c.email}</td>
              <td data-label="Actions"><Button size="sm" variant="secondary" onClick={() => open(c._id)}>View</Button></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      {pager}
      <Dialog open={picked !== null} onClose={() => setPicked(null)} title={picked?.customer.name ?? ""} description={picked?.customer.email}>
        <div className="dt">
          {picked?.customer.phone && <DetailCard title="Contact"><Facts rows={[["Phone", picked.customer.phone]]} /></DetailCard>}
          <DetailCard title="Orders">
            {picked?.orders.length === 0 && <p>No orders yet.</p>}
            <ul className="dt-rows">{picked?.orders.map((o) => (
              <li key={o._id}><span>#{o._id.slice(-6)}</span><OrderStatusBadge status={o.status} /><strong>{formatPrice(o.totalAmount)}</strong></li>
            ))}</ul>
          </DetailCard>
        </div>
      </Dialog>
    </div></section>
  );
}
