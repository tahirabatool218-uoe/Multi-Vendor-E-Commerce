import { Link } from "react-router-dom";
import Badge, { type BadgeTone } from "../ui/Badge";
import { formatPrice } from "../../utils/formatters";
import "../../styles/seller.css";

export const TABS = ["Dashboard", "Products", "Orders", "Reviews", "Analytics", "Store"];
const LABELS: Record<string, string> = { Store: "Store settings" };

export function SellerNav({ active }: { active: string }) {
  const item = (label: string, to: string, key: string) => (
    <Link key={key} to={to} aria-current={active === key ? "page" : undefined}>{label}</Link>
  );
  return (
    <nav className="sc-nav" aria-label="Seller centre">
      {TABS.map((t) => item(LABELS[t] ?? t, t === "Dashboard" ? "/seller" : `/seller?tab=${t}`, t))}
      {item("Earnings & payouts", "/seller/earnings", "Earnings")}
    </nav>
  );
}

const TONES: Record<string, BadgeTone> = { Pending: "warning", Processing: "info", Shipped: "primary", Delivered: "success", Cancelled: "danger" };
export const StatusBadge = ({ status }: { status: string }) => <Badge tone={TONES[status] ?? "neutral"}>{status}</Badge>;

export function SalesTrend({ trend }: { trend: { _id: string; revenue: number }[] }) {
  const top = Math.max(1, ...trend.map((t) => t.revenue));
  if (!trend.length) return <p className="sc-empty">No delivered sales in this period.</p>;
  return (
    <ul className="sc-bars">
      {trend.map((t) => (
        <li key={t._id}>
          <span>{t._id.slice(0, 10)}</span>
          <span className="sc-bar"><i style={{ width: `${(t.revenue / top) * 100}%` }} /></span>
          <strong>{formatPrice(t.revenue)}</strong>
        </li>
      ))}
    </ul>
  );
}
