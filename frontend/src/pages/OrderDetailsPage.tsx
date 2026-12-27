import { useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { cancelOrder } from "../services/orderService";
import { getApiErrorMessage } from "../utils/errors";
import { FALLBACK_SELLER_NAME } from "../utils/cart";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import PayNowButton from "../components/orders/PayNowButton";
import { canPayNow, paymentMethodLabel, paymentStatusLabel } from "../utils/payments";
import OrderTimeline from "../components/orders/OrderTimeline";
import Button from "../components/ui/Button";
import Dialog from "../components/ui/Dialog";
import type { Order, OrderItem } from "../types";
import useOrder from "../hooks/useOrder";
import useDocumentTitle from "../hooks/useDocumentTitle";
import { getLineTotal } from "../utils/cart";
import { formatPrice } from "../utils/formatters";
import { formatOrderDate, shortOrderId } from "../utils/orders";
import OrderStatusBadge from "../components/orders/OrderStatusBadge";
import ProductImage from "../components/product/ProductImage";
import PageSkeleton from "../components/ui/PageSkeleton";
import ErrorMessage from "../components/ui/ErrorMessage";
import EmptyState from "../components/ui/EmptyState";
import { ChevronRightIcon, ReceiptIcon } from "../components/ui/Icons";

function Breadcrumb({ current }: { current?: string }) {
  return (
    <nav className="breadcrumb" aria-label="Breadcrumb">
      <Link to="/orders">My orders</Link>
      {current && (
        <>
          <ChevronRightIcon size={14} />
          <span aria-current="page">{current}</span>
        </>
      )}
    </nav>
  );
}

// Orders placed before sellers were recorded fall back to the product's seller.
function sellerName(item: OrderItem): string {
  const current = item.product?.createdBy;
  return item.sellerName ?? (current && typeof current === "object" ? current.name : FALLBACK_SELLER_NAME);
}

function groupBySeller(items: OrderItem[]): [string, { name: string; items: OrderItem[] }][] {
  const groups = new Map<string, { name: string; items: OrderItem[] }>();
  for (const item of items) {
    const name = sellerName(item);
    const key = item.seller ?? name;
    const group = groups.get(key) ?? { name, items: [] };
    group.items.push(item);
    groups.set(key, group);
  }
  return [...groups];
}

// The whole order, or this seller's parcel, has arrived.
function isDelivered(order: Order, item: OrderItem): boolean {
  if (order.status === "Cancelled") return false;
  const parcels = (order.sellers ?? []) as { seller: string; status?: string }[];
  return order.status === "Delivered" || parcels.some((s) => s.seller === item.seller && s.status === "Delivered");
}

function parcelStatus(order: Order, item: OrderItem): string {
  if (order.status === "Cancelled" || order.status === "Delivered") return "";
  const parcels = (order.sellers ?? []) as { seller: string; status?: string }[];
  const status = parcels.find((s) => s.seller === item.seller)?.status;
  return status ? ` · ${status}` : "";
}

function CancelOrder({ orderId, onCancelled }: { orderId: string; onCancelled: (order: Order | null) => void }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleCancel() {
    setBusy(true);
    setError("");
    try {
      onCancelled(await cancelOrder(orderId));
      setOpen(false);
      toast({ tone: "success", title: "Order cancelled" });
    } catch (err) {
      setError(getApiErrorMessage(err, "Couldn't cancel this order. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button variant="secondary" block onClick={() => setOpen(true)}>
        Cancel order
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Cancel this order?"
        description="All items in this order will be cancelled. This cannot be undone."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Keep order
            </Button>
            <Button variant="danger" onClick={handleCancel} disabled={busy} aria-busy={busy}>
              {busy ? "Cancelling…" : "Cancel order"}
            </Button>
          </>
        }
      >
        {error && (
          <p className="feedback feedback--error" role="alert">
            {error}
          </p>
        )}
      </Dialog>
    </>
  );
}

export default function OrderDetailsPage() {
  const { id } = useParams();
  const location = useLocation();
  const { role } = useAuth();
  const { order: loaded, status, error, reload } = useOrder(id);
  // The server's answer to a cancellation replaces the loaded copy.
  const [updated, setUpdated] = useState<Order | null>(null);
  const order = updated && updated._id === loaded?._id ? updated : loaded;

  useDocumentTitle(order ? `Order ${shortOrderId(order._id)}` : "Order");

  if (status === "loading") {
    return (
      <section className="page">
        <div className="container">
          <Breadcrumb />
          <PageSkeleton label="Loading order…" />
        </div>
      </section>
    );
  }

  if (status === "not-found") {
    return (
      <section className="page">
        <div className="container">
          <Breadcrumb />
          <EmptyState
            icon={<ReceiptIcon size={22} />}
            title="Order not found"
            message="This order doesn't exist or isn't on your account."
            actionLabel="Back to my orders"
            actionTo="/orders"
          />
        </div>
      </section>
    );
  }

  if (status === "error") {
    return (
      <section className="page">
        <div className="container">
          <Breadcrumb />
          <ErrorMessage title="Order unavailable" message={error} onRetry={reload} />
        </div>
      </section>
    );
  }

  if (!order) {
    return (
      <section className="page">
        <div className="container">
          <Breadcrumb />
          <EmptyState
            icon={<ReceiptIcon size={22} />}
            title="Order not found"
            message="This order doesn't exist or isn't on your account."
            actionLabel="Back to my orders"
            actionTo="/orders"
          />
        </div>
      </section>
    );
  }

  const items = Array.isArray(order.items) ? order.items : [];
  const justPlaced = location.state?.orderPlaced === true && order.status !== "Cancelled";

  return (
    <section className="page">
      <div className="container">
        <Breadcrumb current={`Order ${shortOrderId(order._id)}`} />

        {justPlaced && (
          <p className="feedback feedback--success" role="status">
            {canPayNow(order) ? "Your order is saved and awaiting payment." : "Thank you! Your order has been placed."}
          </p>
        )}

        {location.state?.paymentError && canPayNow(order) && (
          <p className="feedback feedback--error" role="alert">
            {location.state.paymentError}
          </p>
        )}

        <header className="page__header order-header">
          <div>
            <h1 className="page__title">Order {shortOrderId(order._id)}</h1>
            <p className="page__description">Placed {formatOrderDate(order.createdAt, { withTime: true })}</p>
          </div>
          <OrderStatusBadge status={order.status} />
        </header>

        <div className="shop-layout">
          <div className="shop-layout__main order-stack">
            <OrderTimeline order={order} />
            <section className="card order-items" aria-labelledby="order-items-title">
              <h2 id="order-items-title" className="order-panel__title">
                Items
              </h2>
              {groupBySeller(items).map(([key, group]) => (
                <div key={key} className="order-items__seller">
                  <h3 className="seller-group__name">Sold by {group.name}{parcelStatus(order, group.items[0])}</h3>
                  <ul className="order-items__list">
                  {group.items.map((item) => (
                    <li key={item._id ?? `${item.product?._id ?? item.name}`} className="order-line">
                      <div className="order-line__media">
                        <ProductImage src={item.image || item.product?.image} alt={item.name} variant="thumb" />
                      </div>
                      <div className="order-line__info">
                        {item.product?._id ? (
                          <Link to={`/products/${item.product._id}`} className="order-line__name">
                            {item.name}
                          </Link>
                        ) : (
                          <p className="order-line__name">{item.name}</p>
                        )}
                        <p className="order-line__detail">
                          {item.quantity} &times; {formatPrice(item.price)}
                        </p>
                        {role !== "admin" && item.product?._id && isDelivered(order, item) && (
                          <Link to={`/products/${item.product._id}#reviews`} className="order-line__review">
                            Write or view your review
                          </Link>
                        )}
                      </div>
                      <p className="order-line__total">{formatPrice(getLineTotal(item.price, item.quantity))}</p>
                    </li>
                  ))}
                  </ul>
                </div>
              ))}
            </section>
          </div>

          <aside className="summary card" aria-labelledby="order-info-title">
            <h2 id="order-info-title" className="summary__title">
              Order details
            </h2>
            <dl className="order-meta">
              <div>
                <dt>Order ID</dt>
                <dd className="order-meta__id">{order._id}</dd>
              </div>
              <div>
                <dt>Date placed</dt>
                <dd>{formatOrderDate(order.createdAt, { withTime: true })}</dd>
              </div>
              <div>
                <dt>Payment method</dt>
                <dd>{paymentMethodLabel(order.paymentMethod)}</dd>
              </div>
              {paymentStatusLabel(order) && (
                <div>
                  <dt>Payment status</dt>
                  <dd>{paymentStatusLabel(order)}</dd>
                </div>
              )}
              {order.paymentTracker && (
                <div>
                  <dt>Transaction reference</dt>
                  <dd className="order-meta__id">{order.paymentTracker}</dd>
                </div>
              )}
              <div>
                <dt>Shipping address</dt>
                <dd className="order-meta__address">{order.shippingAddress}</dd>
              </div>
            </dl>
            <dl className="summary__rows">
              {order.subtotal !== undefined && (
                <>
                  <div className="summary__row">
                    <dt>Subtotal</dt>
                    <dd>{formatPrice(order.subtotal)}</dd>
                  </div>
                  <div className="summary__row">
                    <dt>Shipping</dt>
                    <dd>{order.shippingFee ? formatPrice(order.shippingFee) : "Free"}</dd>
                  </div>
                </>
              )}
              <div className="summary__row summary__row--total">
                <dt>Total</dt>
                <dd>{formatPrice(order.totalAmount)}</dd>
              </div>
            </dl>
            {canPayNow(order) && role !== "admin" && <PayNowButton orderId={order._id} />}
            {order.status === "Pending" && order.paymentStatus !== "paid" && role !== "admin" && (
              <CancelOrder orderId={order._id} onCancelled={setUpdated} />
            )}
          </aside>
        </div>
      </div>
    </section>
  );
}
