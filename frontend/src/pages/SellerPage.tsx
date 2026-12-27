import { Link, useSearchParams } from "react-router-dom";
import { SalesTrend, SellerNav, StatusBadge, TABS } from "../components/seller/SellerUI";
import ProductImage from "../components/product/ProductImage";
import Badge from "../components/ui/Badge";
import { useEffect, useState, type FormEvent } from "react";
import api from "../services/api";
import Button from "../components/ui/Button";
import Skeleton from "../components/ui/Skeleton";
import { useToast } from "../context/ToastContext";
import StatCard from "../components/ui/StatCard";
import ProductFormModal from "../components/admin/ProductFormModal";
import { deleteProduct } from "../services/productService";
import { getApiErrorMessage } from "../utils/errors";
import { useAuth } from "../context/AuthContext";
import { formatPrice } from "../utils/formatters";
import { SellerAnalytics, SellerOrders } from "./SellerTools";
import SellerReviews from "../components/reviews/SellerReviews";
import SellerProfile from "./SellerProfile";
import type { Product } from "../types";

type Stats = { products: number; active: number; orders: number; pending: number; completed: number; sales: number; lowStock: { name: string; stock: number }[]; best: { name: string; units: number }[] };

export default function SellerPage() {
  const [me, setMe] = useState<{ status: string | null } | null>(null);
  const wanted = useSearchParams()[0].get("tab") ?? "";
  const tab = TABS.includes(wanted) ? wanted : "Dashboard";
  const [recent, setRecent] = useState<{ _id: string; status: string; total: number; createdAt: string }[] | null>(null);
  const [trend, setTrend] = useState<{ _id: string; revenue: number }[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [editing, setEditing] = useState<Product | null | undefined>(undefined);
  const [confirming, setConfirming] = useState("");
  const [query, setQuery] = useState("");
  const [storeName, setStoreName] = useState("");
  const [error, setError] = useState("");
  const [applying, setApplying] = useState(false);
  const isAdmin = useAuth().role === "admin";

  const load = async () => {
    const { data } = await api.get("/seller/me");
    setMe(data);
    if (data.status !== "approved") return;
    const [s, p] = await Promise.all([api.get("/seller/stats"), api.get("/seller/products")]);
    setStats(s.data);
    setProducts(p.data.items);
    // Dashboard extras: a failure here must not hide the main figures.
    api.get("/seller/orders").then((r) => setRecent(r.data.items.slice(0, 5)), () => setRecent(null));
    api.get("/seller/analytics", { params: { unit: "month" } }).then((r) => setTrend(r.data.trend), () => setTrend(null));
  };
  const { toast } = useToast();
  const run = async (action: () => Promise<unknown>, done?: string) => {
    setError("");
    try {
      await action();
      await load();
      if (done) toast({ tone: "success", title: done });
    } catch (e) {
      setError(getApiErrorMessage(e, "Something went wrong"));
    }
  };
  useEffect(() => { void run(async () => {}); }, []);

  const apply = (e: FormEvent) => {
    e.preventDefault();
    setApplying(true);
    void run(async () => {
      try {
        await api.post("/seller/apply", { storeName });
      } catch (err) {
        await load(); // show the status the server already has
        throw err;
      }
    }).finally(() => setApplying(false));
  };
  const match = (text: string) => text.toLowerCase().includes(query.toLowerCase());

  return (
    <section className="page sc"><div className="container">
      <header className="sc-head">
        <div><h1 className="page__title">Seller centre</h1><p className="sc-muted">Manage your products, orders and store.</p></div>
        {me?.status === "approved" && tab === "Products" && <Button size="sm" onClick={() => setEditing(null)}>Add product</Button>}
      </header>
      {error && <p className="field__error" role="alert">{error}</p>}
      {!me && !error && <Skeleton />}
      {me && isAdmin && <p>Admin accounts can't apply to sell. Log in with a customer account.</p>}
      {me && !isAdmin && (!me.status || me.status === "rejected") && (
        <form className="admin-header__actions" onSubmit={apply}>
          {me.status === "rejected" && <p>Your application was not approved. You can apply again.</p>}
          <input className="input" aria-label="Store name" placeholder="Store name" required minLength={2} maxLength={60} value={storeName} onChange={(e) => setStoreName(e.target.value)} />
          <Button type="submit" size="sm" disabled={applying}>Apply to sell</Button>
        </form>
      )}
      {me?.status === "pending" && <p>Your application is waiting for admin approval.</p>}
      {me?.status === "suspended" && <p>Your seller account is suspended.</p>}
      {me?.status === "approved" && (
        <>
          <SellerNav active={tab} />
          {tab === "Products" && <div className="sc-filters" role="search"><label>Search products<input className="input" type="search" placeholder="Type a product name" value={query} onChange={(e) => setQuery(e.target.value)} /></label></div>}
          {tab === "Dashboard" && stats && (
            <>
              <div className="sc-stats">
                <StatCard label="Total sales" value={formatPrice(stats.sales)} />
                <StatCard label="Total orders" value={String(stats.orders)} hint={`${stats.pending} pending, ${stats.completed} completed`} />
                <StatCard label="Total products" value={String(stats.products)} hint={`${stats.active} in stock`} />
                <StatCard label="Low stock products" value={String(stats.lowStock.length)} />
              </div>
              <div className="sc-cols">
                <div className="sc-panel"><h2>Recent orders</h2>
                  {!recent ? <p className="sc-empty">Recent orders are not available yet.</p> : !recent.length ? <p className="sc-empty">No orders yet.</p> : (
                    <ul className="sc-list">{recent.map((o) => <li key={o._id}><Link to={`/seller/orders/${o._id}`}>#{o._id.slice(-6)}</Link><span>{new Date(o.createdAt).toLocaleDateString()}</span><StatusBadge status={o.status} /><strong>{formatPrice(o.total)}</strong></li>)}</ul>
                  )}
                </div>
                <div className="sc-panel"><h2>Monthly sales</h2>{trend ? <SalesTrend trend={trend} /> : <p className="sc-empty">Sales data is not available yet.</p>}</div>
                <div className="sc-panel"><h2>Low stock</h2>
                  {stats.lowStock.length ? <ul className="sc-list">{stats.lowStock.map((p, i) => <li key={i}><span>{p.name}</span><Badge tone={p.stock ? "warning" : "danger"}>{p.stock ? `${p.stock} left` : "Out of stock"}</Badge></li>)}</ul> : <p className="sc-empty">Nothing is running low.</p>}
                </div>
                <div className="sc-panel"><h2>Best sellers</h2>
                  {stats.best.length ? <ul className="sc-list">{stats.best.map((p, i) => <li key={i}><span>{p.name}</span><strong>{p.units} sold</strong></li>)}</ul> : <p className="sc-empty">No delivered sales yet.</p>}
                </div>
              </div>
            </>
          )}
          {tab === "Products" && (
            <>
              {!products.length ? <p className="sc-panel sc-empty">No products yet. Use “Add product” to list your first one.</p> : !products.some((p) => match(p.name)) ? <p className="sc-panel sc-empty">No products match your search.</p> : (
              <div className="admin-table-wrap"><table className="admin-table">
                <thead><tr>{["Product", "Category", "Price", "Stock", "Status", "Discount % and actions"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
                <tbody>{products.filter((p) => match(p.name)).map((p) => (
                <tr key={p._id}>
                  <td data-label="Product"><div className="sc-product"><ProductImage src={p.image ?? ""} alt={p.name} variant="thumb" /><span>{p.name}</span></div></td>
                  <td data-label="Category">{p.category}</td>
                  <td data-label="Price">{formatPrice(p.price)}{p.discount ? <p className="sc-muted">{p.discount}% off</p> : null}</td>
                  <td data-label="Stock">{p.stock}</td>
                  <td data-label="Status"><Badge tone={p.published === false ? "neutral" : "success"}>{p.published === false ? "Unpublished" : "Published"}</Badge></td>
                  <td data-label="Actions">
                  <div className="admin-header__actions">
                    <label className="sc-inline">Discount %<input className="input sc-discount" type="number" min={0} max={90} aria-label={`Discount % for ${p.name}`} title="Discount %" defaultValue={p.discount ?? 0}
                      onBlur={(e) => { const discount = Number(e.target.value); if (discount !== (p.discount ?? 0)) void run(() => api.put(`/products/${p._id}`, { discount }), "Discount saved"); }} /></label>
                    <Button size="sm" variant="secondary" onClick={() => setEditing(p)}>Edit</Button>
                    <Button size="sm" variant="secondary" onClick={() => void run(() => api.put(`/products/${p._id}`, { published: p.published === false }), p.published === false ? "Published" : "Unpublished")}>
                      {p.published === false ? "Publish" : "Unpublish"}
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => (confirming === p._id ? void run(() => deleteProduct(p._id), "Product deleted") : setConfirming(p._id))}>
                      {confirming === p._id ? "Confirm delete" : "Delete"}
                    </Button>
                  </div>
                  </td>
                </tr>
                ))}</tbody>
              </table></div>
              )}
            </>
          )}
          {tab === "Orders" && <SellerOrders />}
          {tab === "Reviews" && <SellerReviews />}
          {tab === "Analytics" && <SellerAnalytics />}
          {tab === "Store" && <SellerProfile />}
          {editing !== undefined && <ProductFormModal product={editing} onClose={() => setEditing(undefined)} onSaved={() => { setEditing(undefined); void run(async () => {}, "Product saved"); }} />}
        </>
      )}
    </div></section>
  );
}
