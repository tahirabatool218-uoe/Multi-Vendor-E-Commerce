import { responsiveImage } from "../utils/images";
import "../styles/refunds.css";
import Facts, { DetailCard } from "../components/ui/Facts";

export interface Refund {
  _id: string; refundId: string; status: string; amount: number; reason: string; details?: string;
  createdAt: string; gatewayReference?: string; method?: string;
  items: { product: string; name: string; quantity: number; price: number }[];
  user?: { name: string; email: string };
  order?: { _id: string; paymentMethod: string; totalAmount: number; createdAt: string; shippingAddress: string; items: { product: string; image?: string }[] };
  history: { status: string; note?: string; at: string }[];
}
export const money = (n: number) => `Rs ${n.toLocaleString("en-PK")}`;
export const payMethod = (r: Refund) => (r.order?.paymentMethod === "safepay" ? "Safepay" : "Cash on delivery");
export const StatusBadge = ({ status }: { status: string }) => <span className={`rf-status rs-${status.split(" ")[0]}`}>{status}</span>;

export const Products = ({ r }: { r: Refund }) => (
  <>{r.items.map((i) => {
    const image = r.order?.items.find((x) => x.product === i.product)?.image;
    return (
      <div className="rf-item" key={i.product}>
        {image && <img src={responsiveImage(image, "thumb").src} alt="" width={64} height={64} loading="lazy" decoding="async" />}
        <span>{i.name}<br />{i.quantity} × {money(i.price)}</span>
      </div>
    );
  })}</>
);

export function RefundDetails({ r }: { r: Refund }) {
  return (
    <div className="dt">
      <StatusBadge status={r.status} />
      <DetailCard title="Refund">
        <Facts rows={[["Requested amount", money(r.amount)], ["Reason", r.reason], ["Description", r.details], ["Payment method", payMethod(r)], ["Refunded via", r.method], ["Reference", r.gatewayReference]]} />
      </DetailCard>
      <DetailCard title="Products"><Products r={r} /></DetailCard>
      <DetailCard title="Order">
        <Facts rows={[["Order ID", r.order?._id], ["Order date", r.order && new Date(r.order.createdAt).toLocaleDateString()], ["Order total", r.order && money(r.order.totalAmount)], ["Shipping address", r.order?.shippingAddress], ["Customer", r.user && `${r.user.name} (${r.user.email})`]]} />
      </DetailCard>
      <DetailCard title="Tracking timeline">
        <ol className="rf-line">{r.history.map((h, n) => (
          <li key={n} className={`rs-${h.status.split(" ")[0]}`}>
            <strong>{h.status}</strong><br />{new Date(h.at).toLocaleString()}
            {h.note && <><br />Admin remark: {h.note}</>}
          </li>
        ))}</ol>
      </DetailCard>
    </div>
  );
}
