import Facts, { DetailCard } from "../../components/ui/Facts";
import { useEffect, useState } from "react";
import api from "../../services/api";
import Button from "../../components/ui/Button";
import Dialog from "../../components/ui/Dialog";
import Skeleton from "../../components/ui/Skeleton";
import { useToast } from "../../context/ToastContext";
import { getApiErrorMessage } from "../../utils/errors";
import { formatPrice } from "../../utils/formatters";

type Seller = { _id: string; storeName: string; email: string; sellerStatus: string; products: number; orders: number };
type Detail = {
  profile: { name: string; email: string; storeName: string; storeDescription?: string; storePhone?: string; sellerStatus: string };
  products: { _id: string; name: string; price: number; stock: number; published?: boolean }[];
  performance: { orders: number; units: number; revenue: number };
};

export default function AdminSellersPage() {
  const { toast } = useToast();
  const [items, setItems] = useState<Seller[] | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [detail, setDetail] = useState<Detail | null>(null);
  const [pending, setPending] = useState<{ seller: Seller; to: string } | null>(null);
  const fail = (e: unknown) => toast({ tone: "error", title: getApiErrorMessage(e, "Something went wrong") });
  const load = () => api.get<{ items: Seller[] }>("/admin/sellers", { params: { q, status } }).then((r) => setItems(r.data.items), fail);
  useEffect(() => { void load(); }, [q, status]);
  const confirm = () => {
    if (!pending) return;
    api.patch(`/admin/sellers/${pending.seller._id}`, { status: pending.to }).then(() => { toast({ tone: "success", title: `Seller ${pending.to}` }); return load(); }, fail);
    setPending(null);
  };
  const action = (seller: Seller, to: string, label: string) => <Button size="sm" variant="secondary" onClick={() => setPending({ seller, to })}>{label}</Button>;

  return (
    <section className="page"><div className="container">
      <h1 className="page__title">Sellers</h1>
      <div className="admin-filters">
        <label>Search<input className="input" type="search" aria-label="Search sellers" placeholder="Search sellers" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <label>Status<select className="input" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {["pending", "approved", "rejected", "suspended"].map((s) => <option key={s} value={s}>{s}</option>)}
        </select></label>
      </div>
      {!items && <Skeleton />}
      {items?.length === 0 && <p className="admin-empty">No sellers found.</p>}
      {items && items.length > 0 && (
        <div className="admin-table-wrap"><table className="admin-table">
          <thead><tr><th>Store</th><th>Status</th><th className="num">Products</th><th className="num">Orders</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{items.map((s) => (
            <tr key={s._id}>
              <td data-label="Store"><span className="admin-table__name">{s.storeName}</span><p className="admin-table__meta">{s.email}</p></td>
              <td data-label="Status"><span className={`pill pill--${s.sellerStatus}`}>{s.sellerStatus}</span></td>
              <td data-label="Products" className="num">{s.products}</td>
              <td data-label="Orders" className="num">{s.orders}</td>
              <td className="admin-table__actions">
                <Button size="sm" variant="secondary" onClick={() => void api.get<Detail>(`/admin/sellers/${s._id}`).then((r) => setDetail(r.data), fail)}>Details</Button>
                {s.sellerStatus === "pending" && <>{action(s, "approved", "Approve")}{action(s, "rejected", "Reject")}</>}
                {s.sellerStatus === "approved" && action(s, "suspended", "Suspend")}
                {(s.sellerStatus === "suspended" || s.sellerStatus === "rejected") && action(s, "approved", "Reactivate")}
              </td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      <Dialog open={Boolean(pending)} onClose={() => setPending(null)} title="Change seller status"
        footer={<Button size="sm" onClick={confirm}>Confirm</Button>}>
        <p>Set {pending?.seller.storeName} to {pending?.to}?</p>
      </Dialog>
      <Dialog open={Boolean(detail)} onClose={() => setDetail(null)} title={detail?.profile.storeName ?? "Seller"} variant="drawer">
        {detail && (
          <div className="dt">
            <DetailCard title="Profile"><Facts rows={[["Name", detail.profile.name], ["Email", detail.profile.email], ["Status", detail.profile.sellerStatus], ["Phone", detail.profile.storePhone], ["Description", detail.profile.storeDescription]]} /></DetailCard>
            <DetailCard title="Performance"><Facts rows={[["Orders", detail.performance.orders], ["Units delivered", detail.performance.units], ["Revenue", formatPrice(detail.performance.revenue)]]} /></DetailCard>
            <DetailCard title="Products">
              <ul className="dt-rows">{detail.products.map((p) => <li key={p._id}><span>{p.name}{p.published === false ? " (unpublished)" : ""}</span><span>Stock {p.stock}</span><strong>{formatPrice(p.price)}</strong></li>)}</ul>
            </DetailCard>
          </div>
        )}
      </Dialog>
    </div></section>
  );
}
